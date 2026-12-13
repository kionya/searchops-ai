// 상시 워커 없이 GEO 답변 관측을 주 1회 돌리고 끝내는 배치 진입점. GitHub Actions cron 이 실행한다.
// batch-crawl.ts 와 같은 구조 — 큐(Redis)를 우회하고 processAndPersistGeoAnswerMonitorJob 을 직접 부른다.
//   - ./runtime.js 를 임포트하지 않는다 (bullmq 를 끌고 온다)
//   - parseSearchOpsEnv 를 쓰지 않는다 (REDIS_URL 을 필수로 요구한다)
//
// 대상: Site.geoMonitorEnabled = true 인 사이트. 상한: 사이트당 질문 SEARCHOPS_GEO_BATCH_MAX_QUERIES(기본 10),
// 엔진은 키가 있는 것만(최대 4). 같은 ISO 주에 이미 배치 run 이 있으면 건너뛴다(멱등).
// 키가 하나도 없으면 fixture 만 쌓이므로 기본은 중단한다. dry-run 은 SEARCHOPS_GEO_BATCH_ALLOW_FIXTURE=1.

import { createDnsCitationDomainResolver, createTelegramNotifier } from "@searchops/connectors";
import {
  createPrismaGeoVisibilityPersistenceClient,
  createSearchOpsPrismaClient
} from "@searchops/db";
import { summarizeGeoObservationSources } from "@searchops/geo-core";
import type { GeoAnswerMonitorProvider, GeoAnswerObservation } from "@searchops/types";

import { formatGeoWeeklySummary } from "./geo-weekly-summary.js";
import { processAndPersistGeoAnswerMonitorJob } from "./processor.js";
import { createPlatformGeoProviderResolver } from "./provider-credential-resolver.js";

const maxQueries = Math.min(10, Math.max(1, Number(process.env.SEARCHOPS_GEO_BATCH_MAX_QUERIES) || 10));

const geoPlatformApiKeys = {
  geo_chatgpt: process.env.SEARCHOPS_GEO_CHATGPT_API_KEY,
  geo_claude: process.env.SEARCHOPS_GEO_CLAUDE_API_KEY,
  geo_gemini: process.env.SEARCHOPS_GEO_GEMINI_API_KEY,
  geo_perplexity: process.env.SEARCHOPS_GEO_PERPLEXITY_API_KEY
};
const providerByKey: Record<keyof typeof geoPlatformApiKeys, GeoAnswerMonitorProvider> = {
  geo_chatgpt: "chatgpt",
  geo_claude: "claude",
  geo_gemini: "gemini",
  geo_perplexity: "perplexity"
};
const liveProviders = (Object.keys(geoPlatformApiKeys) as (keyof typeof geoPlatformApiKeys)[])
  .filter((key) => geoPlatformApiKeys[key])
  .map((key) => providerByKey[key]);

/** ISO 주 시작(월요일 00:00 UTC). 같은 주에 두 번 돌면 두 번째는 건너뛴다. */
export function startOfIsoWeek(date: Date) {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

async function main(): Promise<void> {
  const allowFixture = process.env.SEARCHOPS_GEO_BATCH_ALLOW_FIXTURE === "1";
  if (liveProviders.length === 0 && !allowFixture) {
    console.error(
      "[batch-geo] SEARCHOPS_GEO_*_API_KEY 가 하나도 없다. fixture 만 쌓이므로 중단한다(dry-run: SEARCHOPS_GEO_BATCH_ALLOW_FIXTURE=1)."
    );
    process.exitCode = 2;
    return;
  }
  const providers: GeoAnswerMonitorProvider[] =
    liveProviders.length > 0 ? liveProviders : ["chatgpt", "perplexity"];
  const liveExternalApis = liveProviders.length > 0 ? "enabled" : "disabled";

  const prisma = createSearchOpsPrismaClient();
  try {
    const sites = await prisma.site.findMany({
      orderBy: { domain: "asc" },
      select: { competitors: true, country: true, domain: true, id: true, language: true, name: true, organizationId: true },
      where: { archivedAt: null, geoMonitorEnabled: true }
    });
    if (sites.length === 0) {
      console.log("[batch-geo] geoMonitorEnabled 사이트가 없다. 할 일 없음.");
      return;
    }

    const persistenceClient = createPrismaGeoVisibilityPersistenceClient(prisma);
    // 모델 오버라이드(SEARCHOPS_GEO_*_MODEL). 벤더가 모델을 폐기하면 코드 배포 없이 secret 만 바꿔 복구한다.
    // ⚠️ undefined 를 넘기면 리졸버가 기본 모델 대신 undefined 를 그대로 쓴다(2026-09-21 run 35603753397:
    // "you must provide a model parameter", models/undefined 404). 값이 있는 키만 넘긴다.
    // AI 환각 인용을 거른다. 라이브 모드에서만 processor 가 호출한다.
    const citationDomainResolver = createDnsCitationDomainResolver();
    const resolver = createPlatformGeoProviderResolver({
      geoPlatformApiKeys,
      geoProviderModels: Object.fromEntries(
        Object.entries({
          chatgpt: process.env.SEARCHOPS_GEO_CHATGPT_MODEL,
          claude: process.env.SEARCHOPS_GEO_CLAUDE_MODEL,
          gemini: process.env.SEARCHOPS_GEO_GEMINI_MODEL,
          perplexity: process.env.SEARCHOPS_GEO_PERPLEXITY_MODEL
        }).filter(([, model]) => model)
      )
    });
    const observedAt = new Date();
    const weekStart = startOfIsoWeek(observedAt);
    // T7: 제품 알림 채널. 토큰/chat_id 없으면 null → 요약은 로그에만 남는다.
    const notifier = createTelegramNotifier({
      botToken: process.env.SEARCHOPS_TELEGRAM_BOT_TOKEN,
      chatId: process.env.SEARCHOPS_TELEGRAM_PRODUCT_CHAT_ID
    });
    let failures = 0;

    for (const site of sites) {
      try {
        const previous = await prisma.geoVisibilityReport.findFirst({
          orderBy: { runSeq: "desc" },
          select: { evaluatedAt: true, id: true, mentionRate: true, runSeq: true, sov: true },
          where: { runSeq: { not: null }, siteId: site.id }
        });
        const force = process.env.SEARCHOPS_GEO_BATCH_FORCE === "1";
        if (!force && previous && previous.evaluatedAt >= weekStart) {
          console.log(`[batch-geo] ${site.domain} 이번 주 run 이 이미 있다(runSeq=${previous.runSeq}). 건너뜀.`);
          continue;
        }

        // AI 질문 세트만 질의로 쓴다. 검색 수요 키워드(search_demand)는 진단서 키워드 절의 근거이지
        // AI 에게 물을 말이 아니다 — 둘을 섞으면 긴 자연어 질문이 검색량 0 으로 근거에서 탈락한다.
        const keywords = await prisma.keyword.findMany({
          orderBy: { createdAt: "asc" },
          select: { phrase: true },
          take: maxQueries,
          where: { purpose: { in: ["geo_query", "both"] }, siteId: site.id }
        });
        const brandNameMissing = (site.name ?? "").trim() === "";
        const brandName = brandNameMissing ? site.domain : (site.name as string);
        console.log(`[batch-geo] ${site.domain} 브랜드="${brandName}" 질문 ${keywords.length}개 경쟁사 ${site.competitors.length}곳`);
        if (brandNameMissing) {
          console.warn(`[batch-geo] ${site.domain} Site.name 이 없다 — 답변은 한글 병원명을 쓰므로 도메인만으로는 언급을 거의 못 센다.`);
        }
        const providerErrors = new Map<string, string>();
        const queries = (
          keywords.length > 0 ? keywords.map((keyword) => keyword.phrase) : [`${brandName} 추천`, `${brandName} 후기`]
        ).map((query) => ({ query }));

        const result = await processAndPersistGeoAnswerMonitorJob(
          {
            observedAt: observedAt.toISOString(),
            organizationId: site.organizationId,
            providers,
            queries,
            requestedByUserId: "batch",
            siteDomain: site.domain,
            siteId: site.id,
            target: {
              brandName,
              competitors: site.competitors,
              domain: site.domain,
              locale: `${site.language}-${site.country}`,
              market: site.country,
              siteId: site.id
            }
          },
          persistenceClient,
          {
            liveExternalApis,
            resolveCitationDomains: citationDomainResolver,
            onProviderError: (provider, error) => {
              const message = error instanceof Error ? error.message : JSON.stringify(error);
              providerErrors.set(provider, message);
              console.warn(`[batch-geo] ${site.domain} ${provider} 실패 원인: ${message.slice(0, 500)}`);
            },
            resolveGeoProviderAdapters: resolver.resolveGeoProviderAdapters.bind(resolver)
          }
        );

        // provider 별 결과를 남긴다. 키가 있어도 모델명·쿼터·권한 문제로 실패하면 여기서만 보인다.
        console.log(
          `[batch-geo] ${site.domain} providers: ${result.monitorResults
            .map((entry) => `${entry.provider}=${entry.status}${entry.status === "ok" ? `(${entry.observations.length})` : `:${entry.error.code}`}`)
            .join(" ")}`
        );
        if (result.visibilityReport.observations.length === 0) {
          // 관측 0건은 측정이 아니다. runSeq 를 붙이지 않아 이번 주를 소비하지 않게 둔다.
          throw new Error("모든 엔진이 실패해 관측이 0건이다. 위 providers 로그의 오류 코드를 확인하라.");
        }

        // persist 는 id 를 돌려주지 않는다. 방금 만든 최신 행에 run 번호를 붙인다.
        const created = await prisma.geoVisibilityReport.findFirst({
          orderBy: { createdAt: "desc" },
          select: { id: true, mentionRate: true, observations: true, sov: true },
          where: { siteId: site.id }
        });
        if (created === null) {
          throw new Error("리포트가 저장되지 않았다");
        }
        const runSeq = (previous?.runSeq ?? 0) + 1;
        await prisma.geoVisibilityReport.update({
          data: { previousReportId: previous?.id ?? null, runSeq },
          where: { id: created.id }
        });
        const summary = formatGeoWeeklySummary({
          domain: site.domain,
          liveShare: summarizeGeoObservationSources(
            (Array.isArray(created.observations) ? created.observations : []) as Pick<GeoAnswerObservation, "source">[]
          ).liveShare,
          mentionRate: created.mentionRate,
          previous: previous === null ? null : { mentionRate: previous.mentionRate, sov: previous.sov },
          providers: result.monitorResults.filter((entry) => entry.status === "ok").map((entry) => entry.provider),
          failedProviders: result.monitorResults.flatMap((entry) =>
            entry.status === "ok" ? [] : [{ provider: entry.provider, message: providerErrors.get(entry.provider) ?? entry.error.code }]
          ),
          brandNameMissing,
          runSeq,
          sov: created.sov
        });
        console.log(`[batch-geo] ${summary.replace(/\n/gu, " | ")}`);
        if (notifier !== null) {
          // 알림 실패는 측정 실패가 아니다. 경고만 남기고 배치 결과는 그대로 둔다.
          await notifier.sendMessage(summary).catch((error: unknown) => {
            console.warn(`[batch-geo] ${site.domain} 텔레그램 전송 실패`, error);
          });
        }
      } catch (error) {
        failures += 1;
        console.error(`[batch-geo] ${site.domain} 실패`, error);
      }
    }
    if (failures > 0) {
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

await main();

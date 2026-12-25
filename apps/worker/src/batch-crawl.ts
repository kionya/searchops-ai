// 상시 워커 없이 크롤을 한 번 돌리고 끝내는 배치 진입점. GitHub Actions cron 이 실행한다.
//
// 큐를 우회하고 processAndPersistCrawlJob 을 직접 호출한다. 큐가 전달 외에 하던 일
// (재시도·동시성 제한·dead-letter)은 워크플로 재실행·순차 루프·실패 알림이 대신한다.
//
// Redis 를 쓰지 않는다. 그래서 두 가지를 지켜야 한다:
//   - ./runtime.js 를 임포트하지 않는다 (최상단에서 bullmq 를 끌고 온다)
//   - parseSearchOpsEnv 를 쓰지 않는다 (REDIS_URL 을 필수로 요구해 즉시 죽는다)
//
// 크롤 대상은 DB 에 등록된 모든 Site 다. SEARCHOPS_CONSOLE_SITE_IDS 는 적재(미러링)
// 대상만 정한다 — 두 의미를 한 값에 겹쳐 쓰다가 웹에서 등록한 사이트가 영원히 크롤되지
// 않는 사고가 났다. 자세한 경위는 main() 안 findMany 위 주석.

import {
  createPrismaAeoReadinessPersistenceClient,
  createPrismaComplianceFlagPersistenceClient,
  createPrismaCrawlAnalysisPersistenceClient,
  createPrismaCrawlPersistenceClient,
  createPrismaIssueReconcileClient,
  createPrismaSchemaRecommendationRecheckPersistenceClient,
  createRichdocContractBridge,
  createSearchOpsPrismaClient,
  parseRichdocContractConfigFromEnv,
  recheckUncrawledIssues,
  reconcileSiteIssues
} from "@searchops/db";

import { findFixedRules } from "./issue-recheck.js";
import { processAndPersistCrawlJob } from "./processor.js";

// 계약 상한(100)을 넘기면 CrawlJobPayloadSchema 가 던지는데, 그 parse 는 프로세서의
// try 밖이라 CrawlRun 이 queued 로 남고 실패로도 기록되지 않는다. 여기서 미리 자른다.
const maxPages = Math.min(100, Math.max(1, Number(process.env.SEARCHOPS_BATCH_MAX_PAGES) || 25));

async function main(): Promise<void> {
  const contract = parseRichdocContractConfigFromEnv(process.env);
  if (contract === undefined) {
    console.error(
      "[batch-crawl] SEARCHOPS_CONSOLE_SUPABASE_URL / _SERVICE_ROLE_KEY / _SITE_IDS 가 모두 필요하다."
    );
    process.exitCode = 2;
    return;
  }

  const prisma = createSearchOpsPrismaClient();
  try {
    // 등록된 사이트를 전부 크롤한다. 예전에는 SEARCHOPS_CONSOLE_SITE_IDS 에 있는 것만
    // 크롤했는데, 그 목록은 "richdoc 에 미러링할 사이트" 라는 다른 뜻이다. 두 의미를 겹쳐
    // 쓰는 바람에 웹에서 새 사이트를 등록해도 영원히 크롤되지 않았다 — 시크릿을 손으로
    // 고치기 전까지는. 적재 대상 제한은 브리지가 알아서 한다(packages/db 의 richdoc.ts 가
    // siteIds 에 없는 사이트는 push 하지 않는다).
    //
    // ponytail: 사이트 수만큼 순차로 돈다. 워크플로 타임아웃이 30분이라 사이트가 10개를
    // 넘어가면 잘릴 수 있다. 그때는 사이트를 나눠 도는 matrix 로 쪼개라.
    const sites = await prisma.site.findMany({
      orderBy: { domain: "asc" },
      select: { archivedAt: true, domain: true, id: true }
    });

    // 계약에 적힌 id 가 DB 에 없으면 오타이거나 지워진 사이트다. 매일 조용히 누락되면
    // 아무도 모르므로 여기서 실패로 만든다.
    // SITE_IDS 항목은 Site.id 또는 도메인(예: www.gowoonmom.co.kr) — 운영 DB 를 열지 않고도 설정할 수 있게
    // 도메인을 여기서 id 로 바꾼다. 못 찾은 항목은 그대로 두어 아래 missing 검사에 걸리게 한다.
    const siteIds = contract.siteIds.map((x) => sites.find((site) => site.id === x || site.domain === x)?.id ?? x);
    const missing = siteIds.filter((id) => !sites.some((site) => site.id === id));
    let failures = 0;
    if (missing.length > 0) {
      failures += missing.length;
      console.error(`[batch-crawl] DB에 없는 Site.id: ${missing.join(", ")}`);
    }
    if (sites.length === 0) {
      console.error("[batch-crawl] 크롤할 사이트가 없다.");
      process.exitCode = 2;
      return;
    }

    // 등록은 해두되 매일 긁지는 않을 사이트를 빼는 장치는 둘이다 — 환경변수(임시 제외)와
    // Site.archivedAt(보관: 사이트 목록·다른 배치에서도 빠진다).
    // ⚠️ 위 계약 검사(missing)는 필터 전 목록으로 한다. 스킵은 "크롤하지 않는다" 는
    // 뜻이지 "DB 에 없다" 는 뜻이 아니라서, 섞으면 richdoc 계약이 엉뚱하게 깨진다.
    const skipSiteIds = new Set(
      (process.env.SEARCHOPS_CRAWL_SKIP_SITE_IDS ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter((value) => value.length > 0),
    );
    // 보관(archivedAt)도 스킵과 같은 자리에서 뺀다 — 계약 검사(missing)는 필터 전 목록 그대로다.
    const crawlTargets = sites.filter((site) => !skipSiteIds.has(site.id) && site.archivedAt === null);
    // 조용히 빠지면 "왜 이 사이트만 데이터가 안 늘지" 를 아무도 못 찾는다.
    for (const site of sites) {
      if (skipSiteIds.has(site.id)) {
        console.log(`[batch-crawl] 건너뜀(SEARCHOPS_CRAWL_SKIP_SITE_IDS): ${site.domain}`);
      } else if (site.archivedAt !== null) {
        console.log(`[batch-crawl] 건너뜀(보관된 사이트): ${site.domain}`);
      }
    }
    for (const id of skipSiteIds) {
      if (!sites.some((site) => site.id === id)) {
        console.warn(`[batch-crawl] 스킵 목록의 Site.id 가 DB 에 없다: ${id}`);
      }
    }
    if (crawlTargets.length === 0) {
      console.error("[batch-crawl] 스킵을 적용하고 나니 크롤할 사이트가 없다.");
      process.exitCode = 2;
      return;
    }

    const persistenceClient = createPrismaCrawlPersistenceClient(prisma);
    const crawlAnalysisClient = createPrismaCrawlAnalysisPersistenceClient(prisma);
    const aeoReadinessClient = createPrismaAeoReadinessPersistenceClient(prisma);
    const complianceFlagClient = createPrismaComplianceFlagPersistenceClient(prisma);
    const schemaRecommendationRecheckClient =
      createPrismaSchemaRecommendationRecheckPersistenceClient(prisma);
    const richdocBridge = createRichdocContractBridge({ prisma, ...contract, siteIds });
    const issueReconcileClient = createPrismaIssueReconcileClient(prisma);

    for (const site of crawlTargets) {
      const startUrl = `https://${site.domain}/`;
      try {
        // CrawlRun 행이 먼저 있어야 한다. 없으면 결과 저장(update)이 실패하고,
        // 실패 경로의 markCrawlRunFailed 도 같이 터져 원래 원인이 가려진다.
        const crawlRun = await prisma.crawlRun.create({
          data: {
            siteId: site.id,
            status: "queued",
            summary: { maxPages, startUrl }
          }
        });

        const result = await processAndPersistCrawlJob(
          {
            crawlRunId: crawlRun.id,
            maxPages,
            pages: [], // 비워두면 프로세서가 직접 크롤한다
            requestedByUserId: "batch",
            siteDomain: site.domain,
            siteId: site.id,
            startUrl
          },
          persistenceClient,
          {
            aeoReadinessClient,
            complianceFlagClient,
            crawlAnalysisClient,
            // AEO·컴플라이언스는 크롤 결과를 지키려고 예외를 삼킨다. 그 실패를 여기서
            // 세지 않으면 매일 밤 전패해도 워크플로가 초록불이라 0건 상태를 아무도 모른다.
            // 크롤 잡 자체는 성공으로 끝내고, 배치 실행만 실패로 표시한다.
            onPostprocessFailure: (label, error) => {
              failures += 1;
              console.error(`[batch-crawl] ${site.domain} 후처리 실패(${label})`, error);
            },
            richdocBridge,
            schemaRecommendationRecheckClient
          }
        );
        console.log(
          `[batch-crawl] ${site.domain} ${result.status} pages=${result.summary.pagesProcessed}`
        );
        // 고쳐졌거나 다시 나온 문제를 지시서 상태에 반영한다. 크롤 결과는 이미 저장됐으므로
        // 여기서 실패해도 크롤은 성공이고, 배치만 실패로 표시한다.
        try {
          const reconciled = await reconcileSiteIssues(issueReconcileClient, { crawlRunId: crawlRun.id, siteId: site.id });
          console.log(
            `[batch-crawl] ${site.domain} 정리 ` +
              (reconciled.skipped
                ? "건너뜀(크롤 미완료·차단 의심)"
                : `resolved=${reconciled.resolved} reopened=${reconciled.reopened} ignored=${reconciled.ignored}`)
          );
          if (!reconciled.skipped) {
            const rechecked = await recheckUncrawledIssues(issueReconcileClient, {
              crawlRunId: crawlRun.id,
              findFixed: findFixedRules,
              siteId: site.id
            });
            console.log(
              `[batch-crawl] ${site.domain} 수집 밖 재판정 pages=${rechecked.pages} resolved=${rechecked.resolved} ` +
                `remaining=${rechecked.remaining}${rechecked.truncated ? " (상한 초과 — 일부만 봤다)" : ""}`
            );
          }
        } catch (error) {
          failures += 1;
          console.error(`[batch-crawl] ${site.domain} 후처리 실패(reconcile)`, error);
        }
        // 크롤은 "성공" 인데 1페이지 이하면 거의 항상 차단이다 — 호스팅의 봇 방어(쿠키 확인 페이지,
        // 해외 IP 차단)가 200 으로 빈 페이지를 주면 링크가 0개라 시작 페이지에서 끝난다.
        // 2026-10 고운몸이 이 상태로 3주간 조용히 "completed pages=1" 이었다.
        // ponytail: 실제로 1페이지짜리 사이트면 매일 오탐이다 — 그런 사이트가 생기면 사이트별 예외를 둔다.
        if (maxPages > 1 && result.summary.pagesProcessed <= 1) {
          failures += 1;
          console.error(
            `[batch-crawl] ${site.domain} 크롤 차단 의심 — pages=${result.summary.pagesProcessed}/${maxPages}. ` +
              "호스팅 봇 차단(해외 IP·쿠키 확인 페이지)을 먼저 확인해라."
          );
        }
      } catch (error) {
        // 한 사이트의 실패가 나머지를 막지 않게 한다. CrawlRun 은 failed 로 기록돼 있다.
        failures += 1;
        console.error(`[batch-crawl] ${site.domain} 실패`, error);
      }
    }

    // 브리지는 적재 실패를 삼킨다(크롤 결과를 깨지 않기 위해). 배치는 미러링이 산출물의
    // 전부이므로 여기서 따로 확인한다 — 없으면 키 회전이나 계약 미적용으로 적재가 전부
    // 실패해도 워크플로가 매일 초록불로 끝난다.
    if (richdocBridge.failureCount > 0) {
      console.error(`[batch-crawl] richdoc 적재 실패 ${richdocBridge.failureCount}건`);
    }
    if (failures > 0 || richdocBridge.failureCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    // 안 하면 Prisma 엔진이 프로세스를 붙잡아 Actions 스텝이 타임아웃까지 매달린다.
    await prisma.$disconnect();
  }
}

await main();

import type { FreshnessTone, TodayBoard } from "@searchops/db";

// 텔레그램 아침 요약의 문장 조립(순수). 휴대폰 한 화면에 들어가야 하고, 같은 경고를 매일
// 반복하지 않는다(설계 1d). 발송·DB 는 batch-digest.ts.

export interface DigestWarning {
  readonly key: string;
  readonly text: string;
}

export interface DigestInput {
  readonly siteName: string;
  readonly todayUrl: string;
  readonly now: Date;
  readonly batchStatus: string;
  readonly warnings: readonly DigestWarning[];
  readonly previousWarningKeys: readonly string[];
  readonly changes: readonly string[];
  readonly search: TodayBoard["search"];
  readonly remaining: number;
  readonly topTitle: string | null;
}

const kstParts = (now: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { day: "numeric", hour: "numeric", hourCycle: "h23", month: "numeric", timeZone: "Asia/Seoul" })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  ) as Record<string, string>;

/** 러너는 UTC 라 시각 판정은 반드시 Asia/Seoul 로 한다. 07시 전 발송은 무음. */
export function isQuietHourKst(now: Date): boolean {
  return Number(kstParts(now).hour) < 7;
}

export function composeDailyDigest(input: DigestInput): { readonly text: string; readonly silent: boolean; readonly warningKeys: readonly string[] } {
  const parts = kstParts(input.now);
  const previous = new Set(input.previousWarningKeys);
  const fresh = input.warnings.filter((warning) => !previous.has(warning.key));
  const continuing = input.warnings.filter((warning) => previous.has(warning.key));
  const lines = [`[${input.siteName}] ${parts.month}월 ${parts.day}일 아침 요약`];
  // 홈페이지에 고칠 것(🔧)과 수집이 안 된 것(🚨)을 섞으면 원장님이 수집 오류로 읽는다(2026-11-22).
  lines.push(...fresh.map((warning) => (isSiteWarning(warning) ? `🔧 홈페이지 수정 필요: ${warning.text}` : `🚨 수집 문제: ${warning.text}`)));
  const continuingSite = continuing.filter(isSiteWarning).length;
  const continuingCollection = continuing.length - continuingSite;
  if (continuingCollection > 0) {
    lines.push(`🚨 계속되는 수집 문제 ${continuingCollection}건`);
  }
  if (continuingSite > 0) {
    lines.push(`🔧 아직 안 고쳐진 홈페이지 문제 ${continuingSite}건`);
  }
  if (input.batchStatus === "failure") {
    lines.push("⚠️ 어젯밤 배치가 실패했습니다 — 일부 숫자가 어제 것일 수 있어요");
  }
  lines.push(...input.changes);
  if (input.search !== null) {
    lines.push(`구글 4주: 노출 ${input.search.impressions.toLocaleString("ko-KR")} · 클릭 ${input.search.clicks.toLocaleString("ko-KR")}`);
  }
  lines.push(
    input.remaining === 0 || input.topTitle === null
      ? "오늘 할 일이 없습니다"
      : `할 일 ${input.remaining}개 · 1순위: ${input.topTitle}`,
  );
  lines.push(input.todayUrl);
  return { silent: isQuietHourKst(input.now), text: lines.join("\n"), warningKeys: input.warnings.map((warning) => warning.key) };
}

/** 수집은 정상인데 홈페이지 쪽을 고쳐야 하는 경고. 나머지는 전부 수집 문제다. */
const isSiteWarning = (warning: DigestWarning) => warning.key === "legacy-broken";

const toneText: Partial<Record<FreshnessTone, string>> = { failed: "실패", stale: "지연" };

export function collectDigestWarnings(input: {
  readonly legacyBrokenTitle: string | null;
  readonly lastCrawlPages: number | null;
  readonly freshnessItems: readonly { readonly key: string; readonly label: string; readonly tone: FreshnessTone }[];
  /** 화면 버튼으로 요청했는데 1시간 넘게 "대기 중"인 크롤·동기화 수. 워커가 죽어 있다는 신호다. */
  readonly stuckRequests?: number;
}): readonly DigestWarning[] {
  const warnings: DigestWarning[] = [];
  if (input.legacyBrokenTitle !== null) {
    warnings.push({ key: "legacy-broken", text: input.legacyBrokenTitle });
  }
  if (input.lastCrawlPages !== null && input.lastCrawlPages <= 1) {
    warnings.push({ key: "crawl-blocked", text: "어젯밤 크롤이 1페이지만 읽었어요 — 호스팅 차단 의심" });
  }
  if ((input.stuckRequests ?? 0) > 0) {
    warnings.push({
      key: "stuck-requests",
      text: `화면에서 요청한 작업 ${input.stuckRequests}건이 1시간 넘게 처리되지 않았어요 — 처리 서버(워커) 확인 필요, 새벽 자동 수집으로는 반영됨`
    });
  }
  for (const item of input.freshnessItems) {
    const text = toneText[item.tone];
    if (text !== undefined) {
      warnings.push({ key: `stale-${item.key}`, text: `${item.label}: ${text}` });
    }
  }
  return warnings;
}

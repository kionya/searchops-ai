// T7: batch-geo 가 사이트별로 1통 보내는 주간 요약 문안. 순수 함수 — 테스트는 여기서.

export interface GeoWeeklySummaryInput {
  readonly domain: string;
  readonly runSeq: number;
  readonly mentionRate: number;
  readonly sov: number | null;
  readonly liveShare: number;
  readonly previous: { readonly mentionRate: number; readonly sov: number | null } | null;
  /** 관측을 실제로 낸 엔진만. */
  readonly providers: readonly string[];
  /** 호출했지만 실패한 엔진과 원문 오류. 요약에는 사람이 읽을 사유로 바꿔 싣는다. */
  readonly failedProviders?: readonly { readonly provider: string; readonly message: string }[];
  /** Site.name 이 없어 브랜드를 도메인으로만 맞췄다. */
  readonly brandNameMissing?: boolean;
}

// 원문 오류를 운영자가 바로 할 일로 읽히는 말로. 모르는 오류는 "호출 실패" — 원문은 batch 로그에 있다.
export function describeProviderFailure(message: string) {
  if (/credit balance|insufficient_quota|billing/iu.test(message)) return "결제 잔액 부족";
  if (/API_KEY_INVALID|api key not valid|invalid[_ ]api[_ ]key|incorrect api key|HTTP 401/iu.test(message)) return "API 키 무효";
  if (/HTTP 403|permission/iu.test(message)) return "권한 없음";
  if (/HTTP 429|rate limit|quota/iu.test(message)) return "호출 한도 초과";
  if (/키가 없|missing.*key|not configured/iu.test(message)) return "키 미설정";
  return "호출 실패";
}

export function formatGeoWeeklySummary(input: GeoWeeklySummaryInput) {
  const delta = (current: number | null, previous: number | null | undefined) =>
    current === null || previous === null || previous === undefined
      ? ""
      : ` (${current - previous >= 0 ? "+" : ""}${current - previous}p)`;
  const lines = [
    `[GEO 주간] ${input.domain} · run #${input.runSeq}`,
    `언급률 ${input.mentionRate}%${delta(input.mentionRate, input.previous?.mentionRate)}`,
    `SOV ${input.sov === null ? "-" : `${input.sov}%`}${delta(input.sov, input.previous?.sov)}`,
    `실측 비율 ${Math.round(input.liveShare * 100)}%${input.liveShare < 1 ? " ⚠ fixture/수동 포함" : ""}`,
    `엔진 ${input.providers.join(", ")}`
  ];
  const failed = input.failedProviders ?? [];
  if (failed.length > 0) {
    lines.push(
      `⚠ 실패한 엔진 ${failed.length}곳 — 이번 주 수치는 ${input.providers.join(", ")} 만으로 낸 것: ` +
        failed.map((entry) => `${entry.provider}(${describeProviderFailure(entry.message)})`).join(", ")
    );
  }
  if (input.brandNameMissing === true) {
    lines.push("⚠ 사이트에 병원 이름이 없어 답변 속 도메인 주소만 셌다 — 언급률이 낮게 나온다");
  }
  return lines.join("\n");
}

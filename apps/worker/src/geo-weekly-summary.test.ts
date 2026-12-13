import { describe, expect, it } from "vitest";

import { formatGeoWeeklySummary } from "./geo-weekly-summary.js";

describe("geo weekly summary (T7)", () => {
  it("formats mention/SOV deltas and flags partial fixture", () => {
    expect(
      formatGeoWeeklySummary({
        domain: "a.example",
        liveShare: 0.5,
        mentionRate: 40,
        previous: { mentionRate: 30, sov: 50 },
        providers: ["chatgpt", "perplexity"],
        runSeq: 4,
        sov: 45
      })
    ).toBe(
      "[GEO 주간] a.example · run #4\n언급률 40% (+10p)\nSOV 45% (-5p)\n실측 비율 50% ⚠ fixture/수동 포함\n엔진 chatgpt, perplexity"
    );
  });

  it("omits deltas on the first run and renders missing SOV as -", () => {
    expect(
      formatGeoWeeklySummary({ domain: "b.example", liveShare: 1, mentionRate: 0, previous: null, providers: ["claude"], runSeq: 1, sov: null })
    ).toBe("[GEO 주간] b.example · run #1\n언급률 0%\nSOV -\n실측 비율 100%\n엔진 claude");
  });

  // 2026-12-07 고운몸: claude(잔액 부족)·gemini(키 무효)가 매주 실패하는데 요약은 "엔진 chatgpt, claude, gemini" 였다.
  it("lists failed engines separately with a plain reason", () => {
    const text = formatGeoWeeklySummary({
      domain: "c.example",
      failedProviders: [
        { provider: "claude", message: "HTTP 400: Your credit balance is too low to access the Anthropic API." },
        { provider: "gemini", message: 'HTTP 400: {"error":{"message":"API key not valid.","reason":"API_KEY_INVALID"}}' },
        { provider: "perplexity", message: "HTTP 500: boom" }
      ],
      liveShare: 1,
      mentionRate: 0,
      previous: null,
      providers: ["chatgpt"],
      runSeq: 5,
      sov: 0
    });
    expect(text).toContain("엔진 chatgpt");
    expect(text).toContain("⚠ 실패한 엔진 3곳 — 이번 주 수치는 chatgpt 만으로 낸 것: claude(결제 잔액 부족), gemini(API 키 무효), perplexity(호출 실패)");
  });

  it("warns when the site has no clinic name so only the domain is matched", () => {
    const text = formatGeoWeeklySummary({
      brandNameMissing: true,
      domain: "d.example",
      liveShare: 1,
      mentionRate: 0,
      previous: null,
      providers: ["chatgpt"],
      runSeq: 1,
      sov: null
    });
    expect(text).toContain("⚠ 사이트에 병원 이름이 없어 답변 속 도메인 주소만 셌다 — 언급률이 낮게 나온다");
  });
});

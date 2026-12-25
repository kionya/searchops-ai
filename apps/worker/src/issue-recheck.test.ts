import { describe, expect, it } from "vitest";

import { findFixedRules } from "./issue-recheck.js";

const URL_117 = "https://gowoonmom.co.kr/column/117";
const FINAL = "https://www.gowoonmom.co.kr/column/117";
const page = (overrides: object) => async () => ({
  body: '<html><head><title>t</title></head><body><h1>h</h1><img src="/a.jpg" alt="설명"></body></html>',
  contentType: "text/html",
  finalUrl: FINAL,
  statusCode: 200,
  truncated: false,
  url: URL_117,
  ...overrides
});

describe("findFixedRules", () => {
  it("returns asked rules that a fresh read no longer finds", async () => {
    await expect(findFixedRules(URL_117, ["IMAGE_ALT_MISSING", "META_DESC_MISSING", "UNKNOWN_RULE"], page({}))).resolves.toEqual(["IMAGE_ALT_MISSING"]);
  });

  it.each([
    ["빈 alt", { body: '<img src="/a.jpg" alt="">' }],
    ["오류 응답", { statusCode: 503 }],
    ["잘린 본문", { truncated: true }],
    ["HTML 아님", { contentType: "application/pdf" }],
    ["다른 페이지로 이동", { finalUrl: "https://www.gowoonmom.co.kr/column" }]
  ])("keeps the issue open: %s", async (_label, overrides) => {
    await expect(findFixedRules(URL_117, ["IMAGE_ALT_MISSING"], page(overrides))).resolves.toEqual([]);
  });

  it("keeps the issue open when the page does not answer", async () => {
    await expect(
      findFixedRules(URL_117, ["IMAGE_ALT_MISSING"], async () => {
        throw new Error("timeout");
      }),
    ).resolves.toEqual([]);
  });
});

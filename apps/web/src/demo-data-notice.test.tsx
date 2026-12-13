import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DemoDataNotice } from "./dashboard-shell";

// 이슈·크롤·URL 화면은 API 가 실패하면 예시 데이터에 실제 사이트 이름을 붙여 보여 줬다 — 표시가 없었다.
describe("DemoDataNotice", () => {
  it("warns with the failure reason when showing fixture data", () => {
    const html = renderToStaticMarkup(<DemoDataNotice errorMessage="SEO issue request failed with 502" source="fixture" />);
    expect(html).toContain("예시 데이터입니다 — 실제 수치가 아닙니다.");
    expect(html).toContain("연결 실패: SEO issue request failed with 502");
  });

  it("renders nothing for real data", () => {
    expect(renderToStaticMarkup(<DemoDataNotice errorMessage={null} source="database" />)).toBe("");
    expect(renderToStaticMarkup(<DemoDataNotice errorMessage={null} source="api" />)).toBe("");
  });
});

import { describe, expect, it } from "vitest";

import { formatKstDateTime } from "./data-freshness";
import { formatDataSourceLabel } from "./korean-labels";

// 2026-12-13 메뉴 전수 점검에서 나온 회귀들.
describe("menu audit regressions", () => {
  it("formats a non-date as '-' instead of crashing the page (/ops/dead-letter)", () => {
    expect(formatKstDateTime("none")).toBe("-");
    expect(formatKstDateTime("2026-12-13T00:00:00.000Z")).toBe("2026-12-13 09:00");
  });

  it("labels direct-DB data as real data, not demo", () => {
    expect(formatDataSourceLabel("database")).toBe("실데이터 (DB 직접)");
    expect(formatDataSourceLabel("api")).toBe("API 데이터");
    expect(formatDataSourceLabel("fixture")).toBe("데모 데이터");
  });
});

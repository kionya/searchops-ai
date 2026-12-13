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

import { parseConnectorSyncForm, parseDeleteSiteConnectorForm } from "./provider-accounts";

// Next.js 서버 액션 폼이 붙이는 내부 칸 때문에 "지금 동기화"·연결 삭제가 늘 validation_error 였다.
describe("server action form parsing", () => {
  it("ignores Next.js $ACTION fields", () => {
    const sync = new FormData();
    sync.append("$ACTION_REF_1", "");
    sync.append("$ACTION_1:0", '{"id":"x","bound":"$@1"}');
    sync.append("providers", "gsc");
    sync.append("providers", "ga4");
    expect(parseConnectorSyncForm(sync)).toEqual(["gsc", "ga4"]);
    const del = new FormData();
    del.append("$ACTION_REF_1", "");
    del.append("provider", "gsc");
    expect(() => parseDeleteSiteConnectorForm(del)).not.toThrow();
  });
});

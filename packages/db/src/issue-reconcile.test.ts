import { describe, expect, it } from "vitest";

import {
  closeIssuesForGoneUrls,
  issueKey,
  recheckUncrawledIssues,
  reconcileSiteIssues,
  type IssueReconcileClient,
  type ReconcileIssueRow
} from "./issue-reconcile.js";

const SITE = "site_1";
const RUN = "crawl_new";
const EBOOK = "https://www.gowoonmom.co.kr/ebook";

function issue(overrides: Partial<ReconcileIssueRow> & { readonly id: string }): ReconcileIssueRow {
  return {
    crawlRunId: "crawl_old",
    ruleId: "H1_MISSING",
    status: "open",
    urlRecord: { crawlRunId: RUN, statusCode: 200, url: `https://www.gowoonmom.co.kr/${overrides.id}` },
    workOrders: [{ id: `wo_${overrides.id}`, organizationId: "org", siteId: SITE, status: "open" }],
    ...overrides
  };
}

function createClient(input: {
  readonly issues: readonly ReconcileIssueRow[];
  readonly crawl?: { status: string; summary: unknown } | null;
  readonly ignoredIssueKeys?: readonly string[];
}) {
  const calls = {
    events: [] as Record<string, unknown>[],
    issueUpdates: [] as unknown[],
    schemaUpdates: [] as unknown[],
    workOrderUpdates: [] as unknown[]
  };
  const client: IssueReconcileClient = {
    closedLoopAuditEvent: {
      async create(args) {
        calls.events.push(args.data);
        return args;
      }
    },
    crawlRun: {
      async findUnique() {
        return input.crawl === null
          ? null
          : { id: RUN, siteId: SITE, ...(input.crawl ?? { status: "completed", summary: { pagesProcessed: 25 } }) };
      }
    },
    seoIssue: {
      async findMany(args) {
        const urls = args.where.urlRecord.url?.in;
        return input.issues.filter((row) => urls === undefined || (row.urlRecord !== null && urls.includes(row.urlRecord.url)));
      },
      async update(args) {
        calls.issueUpdates.push(args);
        return args;
      }
    },
    schemaRecommendation: {
      async updateMany(args) {
        calls.schemaUpdates.push(args);
        return { count: 0 };
      }
    },
    site: {
      async findUnique() {
        return { id: SITE, ignoredIssueKeys: [...(input.ignoredIssueKeys ?? [])] };
      }
    },
    workOrder: {
      async update(args) {
        calls.workOrderUpdates.push(args);
        return args;
      }
    }
  };
  return { calls, client };
}

describe("recheckUncrawledIssues", () => {
  it("closes only what a fresh read no longer finds, on pages this crawl did not reach", async () => {
    const old = { crawlRunId: "crawl_old", statusCode: 200, url: "https://www.gowoonmom.co.kr/column/117" };
    const { calls, client } = createClient({
      issues: [
        issue({ id: "alt", ruleId: "IMAGE_ALT_MISSING", urlRecord: old }),
        issue({ id: "h1", urlRecord: old }),
        issue({ id: "ignored", status: "ignored", urlRecord: old }),
        issue({ id: "crawled" })
      ]
    });
    const asked: unknown[] = [];
    const result = await recheckUncrawledIssues(client, {
      crawlRunId: RUN,
      findFixed: async (url, ruleIds) => {
        asked.push([url, ruleIds]);
        return ["IMAGE_ALT_MISSING"];
      },
      siteId: SITE
    });
    expect(asked).toEqual([[old.url, ["IMAGE_ALT_MISSING", "H1_MISSING"]]]);
    expect(result).toEqual({ pages: 1, remaining: 1, resolved: 1, truncated: false });
    expect(calls.issueUpdates).toEqual([{ data: { status: "resolved" }, where: { id: "alt" } }]);
    expect(calls.workOrderUpdates).toEqual([{ data: { status: "done" }, where: { id: "wo_alt" } }]);
  });
});

describe("reconcileSiteIssues", () => {
  it("resolves issue on crawled url that was not re-detected", async () => {
    const { calls, client } = createClient({ issues: [issue({ id: "a" })] });
    await expect(reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE })).resolves.toEqual({
      ignored: 0,
      reopened: 0,
      resolved: 1,
      skipped: false
    });
    expect(calls.issueUpdates).toEqual([{ data: { status: "resolved" }, where: { id: "a" } }]);
    expect(calls.workOrderUpdates).toEqual([{ data: { status: "done" }, where: { id: "wo_a" } }]);
    expect(calls.events).toHaveLength(1);
    expect(calls.events[0]).toMatchObject({
      eventType: "work_order_done",
      metadata: { crawlRunId: RUN, reason: "not_redetected" },
      source: "worker:reconcile",
      workOrderId: "wo_a"
    });
  });

  // 리뷰 I4: 오류 페이지(429·5xx 등)를 읽고 규칙이 안 걸렸다고 "고쳐짐"으로 치면 안 된다.
  it("does not resolve issues on a url that answered with an error status", async () => {
    const { calls, client } = createClient({
      issues: [issue({ id: "a", urlRecord: { crawlRunId: RUN, statusCode: 429, url: "https://www.gowoonmom.co.kr/a" } })]
    });
    await expect(reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE })).resolves.toMatchObject({ resolved: 0 });
    expect(calls.workOrderUpdates).toEqual([]);
  });

  it("leaves issue on url outside this crawl untouched", async () => {
    const { calls, client } = createClient({
      issues: [issue({ id: "old", urlRecord: { crawlRunId: "crawl_old", statusCode: 200, url: "https://www.gowoonmom.co.kr/web/sub/doctor" } })]
    });
    await expect(reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE })).resolves.toMatchObject({ resolved: 0 });
    expect(calls.issueUpdates).toEqual([]);
    expect(calls.workOrderUpdates).toEqual([]);
  });

  it("skips when crawl looks blocked", async () => {
    const { calls, client } = createClient({
      crawl: { status: "completed", summary: { pagesProcessed: 1 } },
      issues: [issue({ id: "a" })]
    });
    await expect(reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE })).resolves.toEqual({
      ignored: 0,
      reopened: 0,
      resolved: 0,
      skipped: true
    });
    expect(calls.issueUpdates).toEqual([]);
  });

  it("skips when crawl did not complete", async () => {
    const { calls, client } = createClient({ crawl: { status: "failed", summary: null }, issues: [issue({ id: "a" })] });
    await expect(reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE })).resolves.toMatchObject({ skipped: true });
    expect(calls.workOrderUpdates).toEqual([]);
  });

  it("reopens in_review work order when issue is re-detected", async () => {
    const { calls, client } = createClient({
      issues: [
        issue({
          crawlRunId: RUN,
          id: "a",
          workOrders: [{ id: "wo_a", organizationId: "org", siteId: SITE, status: "in_review" }]
        })
      ]
    });
    await expect(reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE })).resolves.toMatchObject({ reopened: 1, resolved: 0 });
    expect(calls.workOrderUpdates).toEqual([{ data: { status: "open" }, where: { id: "wo_a" } }]);
    expect(calls.events[0]).toMatchObject({ eventType: "work_order_reopened", status: "open" });
    expect(String(calls.events[0]?.message)).toContain("다시 확인 필요");
  });

  it("does not touch re-detected issue whose work order is still open", async () => {
    const { calls, client } = createClient({ issues: [issue({ crawlRunId: RUN, id: "a" })] });
    await reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE });
    expect(calls.workOrderUpdates).toEqual([]);
    expect(calls.events).toEqual([]);
  });

  it("keeps ignored issue closed on re-detection", async () => {
    const { calls, client } = createClient({
      ignoredIssueKeys: [issueKey("NOINDEX_ON_IMPORTANT_PAGE", EBOOK)],
      issues: [
        issue({
          crawlRunId: RUN,
          id: "ebook",
          ruleId: "NOINDEX_ON_IMPORTANT_PAGE",
          urlRecord: { crawlRunId: RUN, statusCode: 200, url: EBOOK },
          workOrders: [{ id: "wo_ebook", organizationId: "org", siteId: SITE, status: "done" }]
        })
      ]
    });
    await expect(reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE })).resolves.toMatchObject({ ignored: 1, reopened: 0 });
    expect(calls.issueUpdates).toEqual([{ data: { status: "ignored" }, where: { id: "ebook" } }]);
    // 이미 done 이라 지시서는 그대로, 감사 이벤트도 없다.
    expect(calls.workOrderUpdates).toEqual([]);
  });

  it("closes open work order of a newly ignored issue with reason intended", async () => {
    const { calls, client } = createClient({
      ignoredIssueKeys: [issueKey("NOINDEX_ON_IMPORTANT_PAGE", EBOOK)],
      issues: [issue({ crawlRunId: RUN, id: "ebook", ruleId: "NOINDEX_ON_IMPORTANT_PAGE", urlRecord: { crawlRunId: RUN, statusCode: 200, url: EBOOK } })]
    });
    await reconcileSiteIssues(client, { crawlRunId: RUN, siteId: SITE });
    expect(calls.workOrderUpdates).toEqual([{ data: { status: "done" }, where: { id: "wo_ebook" } }]);
    expect(calls.events[0]).toMatchObject({ metadata: { reason: "intended" } });
  });
});

describe("closeIssuesForGoneUrls", () => {
  it("closeIssuesForGoneUrls closes issues and work orders for given urls", async () => {
    const gone = "https://www.gowoonmom.co.kr/web/sub/doctor";
    const { calls, client } = createClient({
      issues: [
        issue({ id: "x", urlRecord: { crawlRunId: "crawl_old", statusCode: 200, url: gone } }),
        issue({ id: "y", ruleId: "IMAGE_ALT_MISSING", urlRecord: { crawlRunId: "crawl_old", statusCode: 200, url: gone } }),
        issue({ id: "z", status: "resolved", urlRecord: { crawlRunId: "crawl_old", statusCode: 200, url: gone }, workOrders: [{ id: "wo_z", organizationId: "org", siteId: SITE, status: "done" }] })
      ]
    });
    await expect(closeIssuesForGoneUrls(client, { siteId: SITE, urls: [gone] })).resolves.toBe(2);
    expect(calls.workOrderUpdates).toEqual([
      { data: { status: "done" }, where: { id: "wo_x" } },
      { data: { status: "done" }, where: { id: "wo_y" } }
    ]);
    expect(calls.events[0]).toMatchObject({ metadata: { reason: "url_gone" } });
  });

  // 옛 사이트 주소(/web/sub/...)의 JSON-LD 추천 26건+ 이 주소가 사라진 뒤에도 열려 있었다.
  it("resolves open schema recommendations of gone urls", async () => {
    const gone = "https://www.gowoonmom.co.kr/web/sub/doctor";
    const { calls, client } = createClient({ issues: [] });
    await closeIssuesForGoneUrls(client, { siteId: SITE, urls: [gone] });
    expect(calls.schemaUpdates).toEqual([
      {
        data: { status: "resolved" },
        where: {
          pageUrl: {
            in: [gone, "https://gowoonmom.co.kr/web/sub/doctor", "http://www.gowoonmom.co.kr/web/sub/doctor", "http://gowoonmom.co.kr/web/sub/doctor"]
          },
          siteId: SITE,
          status: "open"
        }
      }
    ]);
  });

  // 옛 주소 점검은 https://www.<domain> 한 형태로만 넘긴다. 문제는 크롤 당시 주소(apex·http)로 저장돼 있어
  // 글자 비교로는 영영 안 닫혔다(고운몸 /web/sub/* 7건이 11월 내내 열려 있던 정황).
  it("matches stored apex or http urls of the normalized gone url, including in_review issues", async () => {
    const gone = "https://www.gowoonmom.co.kr/web/sub/doctor";
    const { calls, client } = createClient({
      issues: [
        issue({ id: "apex", urlRecord: { crawlRunId: "crawl_old", statusCode: 200, url: "https://gowoonmom.co.kr/web/sub/doctor" } }),
        issue({ id: "http", status: "in_review", urlRecord: { crawlRunId: "crawl_old", statusCode: 200, url: "http://gowoonmom.co.kr/web/sub/doctor" } }),
        issue({ id: "kept", status: "ignored", urlRecord: { crawlRunId: "crawl_old", statusCode: 200, url: "http://www.gowoonmom.co.kr/web/sub/doctor" } })
      ]
    });
    await closeIssuesForGoneUrls(client, { siteId: SITE, urls: [gone] });
    expect(calls.issueUpdates).toEqual([
      { data: { status: "resolved" }, where: { id: "apex" } },
      { data: { status: "resolved" }, where: { id: "http" } }
    ]);
  });

  it("does nothing for an empty url list", async () => {
    const { calls, client } = createClient({ issues: [issue({ id: "a" })] });
    await expect(closeIssuesForGoneUrls(client, { siteId: SITE, urls: [] })).resolves.toBe(0);
    expect(calls.issueUpdates).toEqual([]);
  });
});

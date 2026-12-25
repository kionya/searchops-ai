import { extractSeoSignals, fetchUrl, isHtmlFetchResult } from "@searchops/crawler-core";
import { analyzeUrlSeoSnapshot, defaultSeoRules } from "@searchops/seo-core";

/** 페이지를 새로 읽어, 물어본 규칙 중 더는 안 걸리는 것만 돌려준다. 제대로 못 읽었으면 아무것도 고쳐졌다고 하지 않는다. */
export async function findFixedRules(
  url: string,
  ruleIds: readonly string[],
  fetchPage: typeof fetchUrl = fetchUrl,
): Promise<readonly string[]> {
  try {
    const page = await fetchPage({ timeoutMs: 15_000, url });
    // 다른 페이지로 넘어간 주소는 옛 주소 점검이 맡는다.
    if (page.statusCode !== 200 || page.truncated || !isHtmlFetchResult(page) || pageKey(page.finalUrl) !== pageKey(url)) {
      return [];
    }
    const snapshot = extractSeoSignals({ finalUrl: page.finalUrl, html: page.body, url });
    const found = new Set<string>(analyzeUrlSeoSnapshot(snapshot).map((issue) => issue.ruleId));
    const known = new Set<string>(defaultSeoRules.map((rule) => rule.id));
    return ruleIds.filter((ruleId) => known.has(ruleId) && !found.has(ruleId));
  } catch {
    return [];
  }
}

/** http/https·www 유무·끝 슬래시만 다른 주소는 같은 페이지로 본다. */
function pageKey(raw: string): string {
  const url = new URL(raw);
  return url.hostname.replace(/^www\./u, "") + url.pathname.replace(/\/+$/u, "") + url.search;
}

import { afterEach, describe, expect, it, vi } from "vitest";

const supabase = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("./supabase-server", () => ({ getSupabaseServerClient: async () => supabase.client }));

import { apiFetch } from "./api-client";

function sessionClient(accessToken: string | null) {
  return {
    auth: {
      getClaims: async () => ({ data: { claims: {} }, error: null }),
      getSession: async () => ({ data: { session: accessToken === null ? null : { access_token: accessToken } }, error: null })
    }
  };
}

async function authorizationSent(): Promise<string | null> {
  const fetchMock = vi.fn(async (_input: string, _init?: RequestInit) => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  await apiFetch("https://api.searchops.test/sites/s1/geo-answer-monitor-jobs", { method: "POST" });
  return new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("authorization");
}

// 2026-12-13 운영: GEO·컴플라이언스·스키마 등 30여 곳이 데모 조직(org_demo) 서비스 토큰으로 API 를 불러
// 실제 병원 사이트 요청이 전부 거절됐다("GEO answer monitor 큐 등록에 실패"). 연동 메뉴만 사용자 토큰이라 됐다.
describe("apiFetch auth", () => {
  afterEach(() => {
    supabase.client = null;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends the signed-in user's token instead of the demo service token", async () => {
    vi.stubEnv("SEARCHOPS_IDP_JWT_HS256_SECRET", "service-secret");
    supabase.client = sessionClient("user-access-token");
    expect(await authorizationSent()).toBe("Bearer user-access-token");
  });

  it("falls back to the service token when nobody is signed in", async () => {
    vi.stubEnv("SEARCHOPS_IDP_JWT_HS256_SECRET", "service-secret");
    supabase.client = sessionClient(null);
    expect(await authorizationSent()).toMatch(/^Bearer ey/);
  });

  it("falls back when the session lookup throws (no request scope)", async () => {
    vi.stubEnv("SEARCHOPS_IDP_JWT_HS256_SECRET", "service-secret");
    supabase.client = {
      auth: {
        getClaims: async () => {
          throw new Error("cookies() called outside a request");
        },
        getSession: async () => ({ data: { session: null }, error: null })
      }
    };
    expect(await authorizationSent()).toMatch(/^Bearer ey/);
  });

  it("keeps a caller-supplied authorization header", async () => {
    supabase.client = sessionClient("user-access-token");
    const fetchMock = vi.fn(async (_input: string, _init?: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("https://api.searchops.test/x", { headers: { authorization: "Bearer explicit" } });
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("authorization")).toBe("Bearer explicit");
  });
});

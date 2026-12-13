import { createHmac } from "node:crypto";

import { getApiBaseUrl } from "./api-base-url";
import { getSupabaseServerClient } from "./supabase-server";

export { getApiBaseUrl };

const TOKEN_TTL_SECONDS = 600;

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function mintServiceToken(secret: string): string {
  const issuedAt = Math.floor(Date.now() / 1000);
  const role = process.env.SEARCHOPS_API_SERVICE_ROLE?.trim() || "owner";
  const header = base64UrlJson({ alg: "HS256", typ: "JWT" });
  const payload = base64UrlJson({
    sub: process.env.SEARCHOPS_API_SERVICE_SUBJECT?.trim() || "user_demo_owner",
    organization_id: process.env.SEARCHOPS_API_SERVICE_ORG?.trim() || "org_demo",
    role,
    token_use: "service",
    user_role: role,
    iat: issuedAt,
    exp: issuedAt + TOKEN_TTL_SECONDS,
  });
  const data = `${header}.${payload}`;
  const signature = createHmac("sha256", secret).update(data).digest("base64url");
  return `${data}.${signature}`;
}

/**
 * Builds the Authorization header for server-side calls to the SearchOps API.
 *
 * When `SEARCHOPS_IDP_JWT_HS256_SECRET` is set (same value as the API runtime),
 * a short-lived HS256 service token is minted so the web dashboards can read
 * authenticated `/ops/*` and tenant-scoped routes. When the secret is absent the
 * caller sends no Authorization header, the API answers 401, and the dashboards
 * fall back to fixture/demo data — so this is safe to deploy before the secret
 * is configured.
 */
export function getApiAuthHeaders(): Record<string, string> {
  const secret = process.env.SEARCHOPS_IDP_JWT_HS256_SECRET?.trim();
  if (!secret) {
    return {};
  }

  return { authorization: `Bearer ${mintServiceToken(secret)}` };
}

/**
 * Drop-in replacement for `fetch` targeting the SearchOps API. Mirrors the
 * `fetch(input, init)` signature, defaults to `cache: "no-store"`, and injects
 * the service Authorization header unless the caller already set one.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("authorization")) {
    // 로그인한 사람의 토큰이 먼저다. 서비스 토큰은 데모 조직(org_demo) 소속이라 운영 API 가
    // 실제 사이트 요청을 거절한다(2026-12-13: GEO·컴플라이언스·스키마 등 화면 기능 전부 실패).
    const userToken = await currentUserAccessToken();
    const auth: Record<string, string> = userToken === null ? getApiAuthHeaders() : { authorization: `Bearer ${userToken}` };
    for (const [key, value] of Object.entries(auth)) {
      headers.set(key, value);
    }
  }

  return fetch(input, { cache: "no-store", ...init, headers });
}

/** 요청 범위 밖(쿠키 없음)이거나 로그인하지 않았으면 null. */
async function currentUserAccessToken(): Promise<string | null> {
  try {
    const supabase = await getSupabaseServerClient();
    if (supabase === null) {
      return null;
    }
    // getClaims() 를 먼저 불러야 라우트 핸들러에서도 세션이 잡힌다(app/api/deployment 와 같은 순서).
    await supabase.auth.getClaims();
    const token = (await supabase.auth.getSession()).data.session?.access_token?.trim();
    return token ? token : null;
  } catch {
    return null;
  }
}

export class ApiAuthenticationRequiredError extends Error {
  readonly code = "authentication_required" as const;

  constructor() {
    super("Authentication is required.");
    this.name = "ApiAuthenticationRequiredError";
  }
}

export async function apiFetchAsUser(
  input: string,
  accessToken: string | null | undefined,
  init: RequestInit = {},
): Promise<Response> {
  const token = accessToken?.trim();
  if (!token) {
    throw new ApiAuthenticationRequiredError();
  }

  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${token}`);

  return fetch(input, { cache: "no-store", ...init, headers });
}

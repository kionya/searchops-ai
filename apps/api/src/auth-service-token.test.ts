import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { createServiceTokenAwareVerifier, type IdpTokenVerifier } from "./auth.js";

const serviceSecret = "service_secret";
const now = new Date("2026-12-13T00:00:00.000Z");
const exp = Math.floor(now.getTime() / 1000) + 600;

function encode(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function hs256(payload: Record<string, unknown>, key = serviceSecret) {
  const head = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
  return `${head}.${createHmac("sha256", key).update(head).digest("base64url")}`;
}

const jwksUserToken = `${encode({ alg: "ES256", kid: "k1", typ: "JWT" })}.${encode({ sub: "user_1" })}.sig`;
const userClaims = { email: null, organizationId: "org_real", principalType: "user", provider: "jwks", role: "owner", subject: "user_1" } as const;
const primary: IdpTokenVerifier = {
  verify(token) {
    if (token === jwksUserToken) return userClaims;
    throw new Error("primary rejected");
  }
};

// agent-caio 같은 프로그램은 사람 로그인(Supabase JWKS)을 할 수 없다. 운영 API 는 JWKS 하나만 받아
// 프로그램 연결이 불가능했다(2026-12-13). 별도 비밀의 HS256 서비스 토큰을 함께 받는다.
describe("createServiceTokenAwareVerifier", () => {
  const verifier = createServiceTokenAwareVerifier({ currentTime: () => now, primary, serviceSecret });

  it("accepts an HS256 service token signed with the service secret", () => {
    const claims = verifier.verify(hs256({ exp, organization_id: "org_real", role: "admin", sub: "agent-caio", token_use: "service" }));
    expect(claims).toMatchObject({ organizationId: "org_real", principalType: "service", role: "admin", subject: "agent-caio" });
  });

  it("still sends human login tokens to the primary verifier", () => {
    expect(verifier.verify(jwksUserToken)).toEqual(userClaims);
  });

  it("refuses a user token forged with the service secret", () => {
    expect(() => verifier.verify(hs256({ exp, organization_id: "org_real", role: "owner", sub: "someone" }))).toThrow(
      /service tokens/u
    );
  });

  it("refuses an HS256 token signed with another secret", () => {
    expect(() =>
      verifier.verify(hs256({ exp, organization_id: "org_real", role: "admin", sub: "x", token_use: "service" }, "wrong"))
    ).toThrow();
  });

  it("reports the service-secret failure, not the primary's, when both reject", () => {
    expect(() =>
      verifier.verify(hs256({ exp, organization_id: "org_real", role: "admin", sub: "x", token_use: "service" }, "wrong"))
    ).toThrow(/signature/iu);
  });

  it("refuses an expired service token", () => {
    expect(() =>
      verifier.verify(hs256({ exp: exp - 3600, organization_id: "org_real", role: "admin", sub: "x", token_use: "service" }))
    ).toThrow();
  });
});

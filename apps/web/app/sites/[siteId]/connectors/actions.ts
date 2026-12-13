"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  ProviderAccountClientError,
  canManageProviderAccounts,
  canRunConnectorSync,
  deleteSiteConnector,
  getCurrentProviderUser,
  parseConnectorSyncForm,
  parseDeleteSiteConnectorForm,
  parseSiteConnectorForm,
  saveSiteConnector,
  triggerSiteConnectorSync,
} from "../../../../src/provider-accounts";

export async function runConnectorSyncAction(siteId: string, formData: FormData) {
  const searchParams = new URLSearchParams();

  try {
    const context = await getCurrentProviderUser();
    if (!canRunConnectorSync(context.role)) {
      throw new ProviderAccountClientError("forbidden");
    }
    const providers = parseConnectorSyncForm(formData);
    const result = await triggerSiteConnectorSync(context, siteId, providers);
    searchParams.set("sync", "queued");
    searchParams.set("runId", result.connectorSyncRunId);
    revalidatePath(siteConnectorsPath(siteId));
  } catch (error) {
    // 사유를 버리면 "실패" 만 남아 원인을 못 찾는다(2026-12-13). 코드는 고정 문자열이라 화면에 내도 된다.
    const reason = error instanceof ProviderAccountClientError ? error.code : "unexpected";
    console.error("[connectors] 동기화 요청 실패", reason, error instanceof Error ? error.message : error);
    searchParams.set("sync", "failed");
    searchParams.set("reason", reason);
  }

  redirect(`${siteConnectorsPath(siteId)}?${searchParams.toString()}`);
}

export async function saveSiteConnectorAction(siteId: string, formData: FormData) {
  let status: ConnectorBindingActionStatus = "saved";
  try {
    const context = await requireCredentialManager();
    await saveSiteConnector(context, { siteId, ...parseSiteConnectorForm(formData) });
    revalidatePath(siteConnectorsPath(siteId));
  } catch {
    status = "failed";
  }
  redirect(`${siteConnectorsPath(siteId)}?binding=${status}`);
}

export async function deleteSiteConnectorAction(siteId: string, formData: FormData) {
  let status: ConnectorBindingActionStatus = "deleted";
  try {
    const context = await requireCredentialManager();
    const input = parseDeleteSiteConnectorForm(formData);
    await deleteSiteConnector(context, siteId, input.provider);
    revalidatePath(siteConnectorsPath(siteId));
  } catch {
    status = "failed";
  }
  redirect(`${siteConnectorsPath(siteId)}?binding=${status}`);
}

type ConnectorBindingActionStatus = "deleted" | "failed" | "saved";

async function requireCredentialManager() {
  const context = await getCurrentProviderUser();
  if (!canManageProviderAccounts(context.role)) {
    throw new ProviderAccountClientError("forbidden");
  }
  return context;
}

function siteConnectorsPath(siteId: string): string {
  return `/sites/${encodeURIComponent(siteId)}/connectors`;
}

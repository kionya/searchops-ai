import {
  ConnectorProviderListSchema,
  ConnectorSyncRunDetailResponseSchema,
  ConnectorSyncRunListResponseSchema,
  CreateConnectorSyncRunRequestSchema,
  CreateConnectorSyncRunResponseSchema,
  type ConnectorProvider,
  type ConnectorSyncResult,
  type ConnectorSyncRun,
  type Site
} from "@searchops/types";

import { apiFetchAsUser } from "./api-client";
import { getApiBaseUrl } from "./api-base-url";
import { getCurrentProviderUser, type ProviderUserContext } from "./provider-accounts";
import { getSiteConnectorSyncHistory } from "./site-database";
import { getFixtureSite, getFixtureSiteId, scopeDemoFixtureToSite } from "./site-fixture-scope";
import { demoSite } from "./work-order-board";

export type ConnectorSyncHistorySource = "api" | "database" | "fixture";
export type ConnectorSyncTriggerStatus = "failed" | "fixture" | "queued";
export type ConnectorSyncRunTone = "complete" | "failed" | "partial" | "queued";
export type ConnectorSyncResultTone = "failed" | "ok" | "partial" | "setup";
export type ConnectorOperationStatus = ConnectorSyncResult["status"] | "not_run" | "queued";
export type ConnectorOperationTone = ConnectorSyncResultTone | "idle" | "queued";

export const connectorProviderOptions = ["gsc", "ga4", "pagespeed", "bing", "cms"] as const satisfies readonly ConnectorProvider[];

export interface ConnectorSyncHistoryData {
  readonly errorMessage: string | null;
  readonly resultsByRunId: Readonly<Record<string, readonly ConnectorSyncResult[]>>;
  readonly runs: readonly ConnectorSyncRun[];
  readonly source: ConnectorSyncHistorySource;
}

export interface ConnectorSyncHistorySummary {
  readonly completed: number;
  readonly failed: number;
  readonly latestStatus: string;
  readonly okResults: number;
  readonly partial: number;
  readonly queued: number;
  readonly setupRequiredResults: number;
  readonly total: number;
  readonly totalRecords: number;
}

export interface ConnectorSyncTriggerResult {
  readonly connectorSyncRunId: string | null;
  readonly errorMessage: string | null;
  readonly jobId: string | null;
  readonly providers: readonly ConnectorProvider[];
  readonly source: ConnectorSyncHistorySource;
  readonly status: ConnectorSyncTriggerStatus;
}

export interface ConnectorSyncTriggerFeedback {
  readonly message: string;
  readonly tone: "info" | "success" | "warning";
}

export interface ConnectorProviderErrorGuidance {
  readonly code: string | null;
  readonly message: string;
  readonly nextAction: string | null;
}

export interface ConnectorOperationGuidance {
  readonly latestRunId: string | null;
  readonly message: string;
  readonly nextAction: string;
  readonly provider: ConnectorProvider;
  readonly recordCount: number;
  readonly retryLabel: string;
  readonly status: ConnectorOperationStatus;
  readonly tone: ConnectorOperationTone;
}

export interface ConnectorCommandCenterSummary {
  readonly actionRequiredProviders: number;
  readonly blockedProviders: number;
  readonly currentRecords: number;
  readonly latestRunId: string | null;
  readonly readyProviders: number;
  readonly totalProviders: number;
}

const connectorSyncHistoryFetchTimeoutMs = 8_000;
const connectorSyncDetailFetchLimit = 8;
const fixtureStartedAt = "2026-05-22T00:00:00.000Z";
const fixtureEndedAt = "2026-05-22T00:01:00.000Z";

export const demoConnectorSyncRuns: ConnectorSyncRun[] = [
  {
    id: "sync_demo_003",
    organizationId: demoSite.organizationId,
    siteId: demoSite.id,
    status: "completed",
    providers: ["gsc", "ga4", "pagespeed"],
    requestedByUserId: "user_demo",
    fixture: true,
    startedAt: "2026-05-22T09:00:00.000Z",
    endedAt: "2026-05-22T09:01:18.000Z",
    summary: {
      failedProviders: 0,
      okProviders: 3,
      partialProviders: 0,
      recordCountsByProvider: {
        bing: 0,
        cms: 0,
        ga4: 1,
        gsc: 1,
        pagespeed: 1
      },
      setupRequiredProviders: 0,
      totalProviders: 3,
      totalRecords: 3
    }
  },
  {
    id: "sync_demo_002",
    organizationId: demoSite.organizationId,
    siteId: demoSite.id,
    status: "partial",
    providers: ["gsc", "pagespeed", "cms"],
    requestedByUserId: "user_demo",
    fixture: true,
    startedAt: "2026-05-21T09:00:00.000Z",
    endedAt: "2026-05-21T09:02:04.000Z",
    summary: {
      failedProviders: 1,
      okProviders: 1,
      partialProviders: 1,
      recordCountsByProvider: {
        bing: 0,
        cms: 1,
        ga4: 0,
        gsc: 0,
        pagespeed: 1
      },
      setupRequiredProviders: 0,
      totalProviders: 3,
      totalRecords: 2
    }
  },
  {
    id: "sync_demo_001",
    organizationId: demoSite.organizationId,
    siteId: demoSite.id,
    status: "failed",
    providers: ["ga4"],
    requestedByUserId: "user_demo",
    fixture: true,
    startedAt: "2026-05-20T09:00:00.000Z",
    endedAt: "2026-05-20T09:00:25.000Z",
    summary: {
      failedProviders: 1,
      okProviders: 0,
      partialProviders: 0,
      recordCountsByProvider: {
        bing: 0,
        cms: 0,
        ga4: 0,
        gsc: 0,
        pagespeed: 0
      },
      setupRequiredProviders: 0,
      totalProviders: 1,
      totalRecords: 0
    }
  }
];

export const demoConnectorSyncResults: ConnectorSyncResult[] = [
  {
    id: "sync_result_demo_gsc_003",
    syncRunId: "sync_demo_003",
    provider: "gsc",
    status: "ok",
    fetchedAt: fixtureStartedAt,
    fixture: true,
    recordCount: 1,
    records: [
      {
        provider: "gsc",
        siteUrl: "https://example-clinic.com/",
        query: "SEO 클리닉",
        page: "https://example-clinic.com/service/seo",
        country: "KR",
        device: "mobile",
        clicks: 12,
        impressions: 120,
        ctr: 0.1,
        position: 3.2,
        startDate: "2026-05-01",
        endDate: "2026-05-20"
      }
    ],
    createdAt: fixtureEndedAt
  },
  {
    id: "sync_result_demo_ga4_003",
    syncRunId: "sync_demo_003",
    provider: "ga4",
    status: "ok",
    fetchedAt: fixtureStartedAt,
    fixture: true,
    recordCount: 1,
    records: [
      {
        provider: "ga4",
        propertyId: "demo-property",
        pagePath: "/service/seo",
        sessions: 94,
        engagedSessions: 61,
        conversions: 4,
        totalUsers: 73,
        startDate: "2026-05-01",
        endDate: "2026-05-20"
      }
    ],
    createdAt: fixtureEndedAt
  },
  {
    id: "sync_result_demo_pagespeed_003",
    syncRunId: "sync_demo_003",
    provider: "pagespeed",
    status: "ok",
    fetchedAt: fixtureStartedAt,
    fixture: true,
    recordCount: 1,
    records: [
      {
        provider: "pagespeed",
        url: "https://example-clinic.com/",
        strategy: "mobile",
        performanceScore: 91,
        accessibilityScore: 88,
        seoScore: 95,
        largestContentfulPaintMs: 2120,
        cumulativeLayoutShift: 0.03,
        interactionToNextPaintMs: 180,
        fetchedAt: fixtureStartedAt
      }
    ],
    createdAt: fixtureEndedAt
  },
  {
    id: "sync_result_demo_cms_002",
    syncRunId: "sync_demo_002",
    provider: "cms",
    status: "partial",
    fetchedAt: "2026-05-21T09:00:00.000Z",
    fixture: true,
    recordCount: 1,
    records: [
      {
        provider: "cms",
        cmsType: "headless",
        externalId: "page_service_seo",
        url: "https://example-clinic.com/service/seo",
        title: "SEO 서비스 페이지",
        status: "published",
        updatedAt: "2026-05-20T06:30:00.000Z"
      }
    ],
    createdAt: "2026-05-21T09:02:04.000Z"
  },
  {
    id: "sync_result_demo_gsc_002",
    syncRunId: "sync_demo_002",
    provider: "gsc",
    status: "failed",
    fetchedAt: "2026-05-21T09:00:00.000Z",
    fixture: true,
    recordCount: 0,
    records: [],
    createdAt: "2026-05-21T09:02:04.000Z"
  },
  {
    id: "sync_result_demo_pagespeed_002",
    syncRunId: "sync_demo_002",
    provider: "pagespeed",
    status: "ok",
    fetchedAt: "2026-05-21T09:00:00.000Z",
    fixture: true,
    recordCount: 1,
    records: [
      {
        provider: "pagespeed",
        url: "https://example-clinic.com/service/seo",
        strategy: "desktop",
        performanceScore: 84,
        accessibilityScore: 90,
        seoScore: 86,
        largestContentfulPaintMs: 1840,
        cumulativeLayoutShift: 0.04,
        interactionToNextPaintMs: 130,
        fetchedAt: "2026-05-21T09:00:00.000Z"
      }
    ],
    createdAt: "2026-05-21T09:02:04.000Z"
  },
  {
    id: "sync_result_demo_ga4_001",
    syncRunId: "sync_demo_001",
    provider: "ga4",
    status: "failed",
    fetchedAt: "2026-05-20T09:00:00.000Z",
    fixture: true,
    recordCount: 0,
    records: [],
    createdAt: "2026-05-20T09:00:25.000Z"
  }
];

export async function loadConnectorSyncHistory(siteOrId: Site | string): Promise<ConnectorSyncHistoryData> {
  try {
    return loadConnectorSyncHistoryAsUser(await getCurrentProviderUser(), siteOrId);
  } catch {
    return emptyProtectedConnectorSyncHistory();
  }
}

export async function loadConnectorSyncHistoryAsUser(
  context: ProviderUserContext,
  siteOrId: Site | string,
): Promise<ConnectorSyncHistoryData> {
  const siteId = getFixtureSiteId(siteOrId);
  if (typeof siteOrId !== "string" && siteOrId.organizationId !== context.organizationId) {
    return emptyProtectedConnectorSyncHistory();
  }
  // 직접 DB 모드: 배치가 쓴 이력을 DB 에서 바로 읽는다. Render API 는 무료 플랜이라
  // 잠들어 있으면 첫 요청이 8초 타임아웃을 넘겨 "불러오지 못했습니다" 만 뜨곤 했다.
  try {
    const history = await getSiteConnectorSyncHistory(siteId);
    if (history !== null) {
      return {
        errorMessage: null,
        resultsByRunId: groupConnectorSyncResultsByRun(history.results),
        runs: history.runs,
        source: "database"
      };
    }
  } catch {
    return {
      ...emptyProtectedConnectorSyncHistory(),
      errorMessage: "동기화 이력을 DB 에서 읽지 못했습니다. 웹 DB 역할의 읽기 권한을 확인하세요."
    };
  }
  const apiBaseUrl = getApiBaseUrl();
  if (apiBaseUrl === null) {
    return emptyProtectedConnectorSyncHistory();
  }

  try {
    const listResponse = await fetchWithTimeoutAsUser(
      `${apiBaseUrl}/sites/${encodeURIComponent(siteId)}/connector-sync-runs`,
      context.accessToken,
      { cache: "no-store" },
    );
    if (!listResponse.ok) {
      return emptyProtectedConnectorSyncHistory();
    }

    const list = ConnectorSyncRunListResponseSchema.parse(await listResponse.json());
    if (list.connectorSyncRuns.some(
      (run) => run.organizationId !== context.organizationId || run.siteId !== siteId,
    )) {
      return emptyProtectedConnectorSyncHistory();
    }
    const recentRuns = list.connectorSyncRuns.slice(0, connectorSyncDetailFetchLimit);
    const detailResults = await Promise.allSettled(
      recentRuns.map(async (run) => {
        const response = await fetchWithTimeoutAsUser(
          `${apiBaseUrl}/connector-sync-runs/${encodeURIComponent(run.id)}`,
          context.accessToken,
          { cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error("detail_unavailable");
        }
        const detail = ConnectorSyncRunDetailResponseSchema.parse(await response.json());
        if (
          detail.connectorSyncRun.organizationId !== context.organizationId ||
          detail.connectorSyncRun.siteId !== siteId ||
          detail.connectorSyncRun.id !== run.id ||
          detail.results.some((result) => result.syncRunId !== run.id)
        ) {
          throw new Error("detail_tenant_mismatch");
        }
        return detail;
      }),
    );
    if (detailResults.some((result) => result.status === "rejected")) {
      return emptyProtectedConnectorSyncHistory();
    }
    const details = detailResults.map((result) => {
      if (result.status !== "fulfilled") {
        throw new Error("detail_unavailable");
      }
      return result.value;
    });
    return {
      errorMessage: null,
      resultsByRunId: groupConnectorSyncResultsByRun(details.flatMap((detail) => detail.results)),
      runs: list.connectorSyncRuns,
      source: "api",
    };
  } catch {
    return emptyProtectedConnectorSyncHistory();
  }
}

function emptyProtectedConnectorSyncHistory(): ConnectorSyncHistoryData {
  return {
    errorMessage: "동기화 이력을 불러오지 못했습니다.",
    resultsByRunId: {},
    runs: [],
    source: "api",
  };
}

async function fetchWithTimeoutAsUser(
  input: string,
  accessToken: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), connectorSyncHistoryFetchTimeoutMs);
  try {
    return await apiFetchAsUser(input, accessToken, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function triggerConnectorSync(
  context: ProviderUserContext,
  siteId: string,
  providers: readonly ConnectorProvider[],
): Promise<ConnectorSyncTriggerResult> {
  const input = CreateConnectorSyncRunRequestSchema.parse({ providers });
  const apiBaseUrl = getApiBaseUrl();
  if (apiBaseUrl === null) {
    return failedConnectorSyncTrigger(input.providers);
  }

  try {
    const response = await fetchWithTimeoutAsUser(
      `${apiBaseUrl}/sites/${encodeURIComponent(siteId)}/connector-sync-runs`,
      context.accessToken,
      {
        body: JSON.stringify(input),
        cache: "no-store",
        headers: {
          "content-type": "application/json"
        },
        method: "POST"
      },
    );
    if (!response.ok) {
      return failedConnectorSyncTrigger(input.providers);
    }

    const output = CreateConnectorSyncRunResponseSchema.parse(await response.json());
    if (
      output.connectorSyncRun.organizationId !== context.organizationId ||
      output.connectorSyncRun.siteId !== siteId ||
      output.connectorSyncRun.requestedByUserId !== context.userId ||
      output.job.payload.connectorSyncRunId !== output.connectorSyncRun.id ||
      output.job.payload.organizationId !== context.organizationId ||
      output.job.payload.siteId !== siteId ||
      output.job.payload.requestedByUserId !== context.userId
    ) {
      return failedConnectorSyncTrigger(input.providers);
    }
    return {
      connectorSyncRunId: output.connectorSyncRun.id,
      errorMessage: null,
      jobId: output.job.id,
      providers: output.connectorSyncRun.providers,
      source: "api",
      status: "queued"
    };
  } catch {
    return failedConnectorSyncTrigger(input.providers);
  }
}

function failedConnectorSyncTrigger(
  providers: readonly ConnectorProvider[],
): ConnectorSyncTriggerResult {
  return {
    connectorSyncRunId: null,
    errorMessage: "커넥터 동기화 실행 요청에 실패했습니다.",
    jobId: null,
    providers,
    source: "api",
    status: "failed",
  };
}

export function createDemoConnectorSyncHistory(siteOrId: Site | string = demoSite): ConnectorSyncHistoryData {
  const site = getFixtureSite(siteOrId);
  const runs = scopeDemoFixtureToSite(demoConnectorSyncRuns, site);
  const results = scopeDemoFixtureToSite(demoConnectorSyncResults, site);

  return {
    errorMessage: null,
    resultsByRunId: groupConnectorSyncResultsByRun(results),
    runs,
    source: "fixture"
  };
}

export function parseConnectorProviders(input: readonly FormDataEntryValue[]) {
  return ConnectorProviderListSchema.parse(input.map((value) => String(value)));
}

export function getConnectorSyncTriggerFeedback(
  status: string | undefined,
  runId: string | undefined,
): ConnectorSyncTriggerFeedback | null {
  if (status === "queued") {
    return {
      message: `커넥터 동기화를 요청했습니다${runId ? `(${runId})` : ""}. 보통 몇 분 안에 끝납니다. 서버가 처리하지 못하면 매일 새벽 3시 자동 수집에서 반영됩니다.`,
      tone: "success"
    };
  }

  if (status === "fixture") {
    return {
      message: "데모 데이터 모드: 실제 커넥터 동기화 작업을 대기열에 넣으려면 SEARCHOPS_API_BASE_URL을 설정하세요.",
      tone: "info"
    };
  }

  if (status === "failed") {
    return {
      message: "커넥터 동기화 요청에 실패했습니다. API 서버를 확인한 뒤 다시 시도하세요.",
      tone: "warning"
    };
  }

  return null;
}

export function groupConnectorSyncResultsByRun(
  results: readonly ConnectorSyncResult[],
): Readonly<Record<string, readonly ConnectorSyncResult[]>> {
  return results.reduce<Record<string, ConnectorSyncResult[]>>((grouped, result) => {
    grouped[result.syncRunId] = [...(grouped[result.syncRunId] ?? []), result];
    return grouped;
  }, {});
}

export function summarizeConnectorSyncHistory(
  history: ConnectorSyncHistoryData,
): ConnectorSyncHistorySummary {
  const allResults = Object.values(history.resultsByRunId).flat();

  return {
    completed: history.runs.filter((run) => run.status === "completed").length,
    failed: history.runs.filter((run) => run.status === "failed").length,
    latestStatus: history.runs[0]?.status ?? "none",
    okResults: allResults.filter((result) => result.status === "ok").length,
    partial: history.runs.filter((run) => run.status === "partial").length,
    queued: history.runs.filter((run) => run.status === "queued" || run.status === "running").length,
    setupRequiredResults: allResults.filter((result) => result.status === "setup_required").length,
    total: history.runs.length,
    totalRecords: allResults.reduce((total, result) => total + result.recordCount, 0)
  };
}

export function getConnectorSyncRunTone(status: string): ConnectorSyncRunTone {
  if (status === "completed") {
    return "complete";
  }

  if (status === "partial") {
    return "partial";
  }

  if (status === "failed") {
    return "failed";
  }

  return "queued";
}

export function getConnectorSyncResultTone(status: string): ConnectorSyncResultTone {
  if (status === "ok") {
    return "ok";
  }

  if (status === "partial") {
    return "partial";
  }

  if (status === "setup_required") {
    return "setup";
  }

  return "failed";
}

export function getConnectorOperationTone(status: ConnectorOperationStatus): ConnectorOperationTone {
  if (status === "not_run") {
    return "idle";
  }

  if (status === "queued") {
    return "queued";
  }

  return getConnectorSyncResultTone(status);
}

export function summarizeConnectorOperations(
  history: ConnectorSyncHistoryData,
): ConnectorOperationGuidance[] {
  return connectorProviderOptions.map((provider) => {
    const latest = findLatestConnectorProviderState(history, provider);
    const guidance = getConnectorSyncProviderErrorGuidance(latest.run, provider);
    const status = latest.result?.status ?? (latest.run ? "queued" : "not_run");

    return {
      latestRunId: latest.run?.id ?? null,
      message: guidance?.message ?? getDefaultConnectorOperationMessage(provider, status),
      nextAction: guidance?.nextAction ?? getDefaultConnectorOperationNextAction(provider, status),
      provider,
      recordCount: latest.result?.recordCount ?? 0,
      retryLabel: status === "ok" ? "다시 실행" : "단독 실행",
      status,
      tone: getConnectorOperationTone(status)
    };
  });
}

export function summarizeConnectorCommandCenter(
  operations: readonly ConnectorOperationGuidance[],
): ConnectorCommandCenterSummary {
  return {
    actionRequiredProviders: operations.filter((operation) =>
      ["idle", "partial", "queued", "setup"].includes(operation.tone),
    ).length,
    blockedProviders: operations.filter((operation) => operation.tone === "failed").length,
    currentRecords: operations.reduce((total, operation) => total + operation.recordCount, 0),
    latestRunId: operations.find((operation) => operation.latestRunId !== null)?.latestRunId ?? null,
    readyProviders: operations.filter((operation) => operation.tone === "ok").length,
    totalProviders: operations.length
  };
}

function findLatestConnectorProviderState(
  history: ConnectorSyncHistoryData,
  provider: ConnectorProvider,
) {
  for (const run of history.runs) {
    const result = history.resultsByRunId[run.id]?.find((item) => item.provider === provider);
    if (result) {
      return { result, run };
    }

    if (run.providers.includes(provider) && (run.status === "queued" || run.status === "running")) {
      return { result: null, run };
    }
  }

  return { result: null, run: null };
}

function getDefaultConnectorOperationMessage(
  provider: ConnectorProvider,
  status: ConnectorOperationStatus,
) {
  const providerName = formatConnectorProvider(provider);

  switch (status) {
    case "ok":
      return `${providerName} 최근 동기화가 정상 완료되었습니다.`;
    case "partial":
      return `${providerName} 최근 동기화가 일부 완료 상태입니다.`;
    case "setup_required":
      return `${providerName} live 설정 보완이 필요합니다.`;
    case "failed":
      return `${providerName} 최근 동기화가 실패했습니다.`;
    case "queued":
      return `${providerName} 동기화가 대기 중입니다. 처리되지 못하면 새벽 3시 자동 수집에서 반영됩니다.`;
    case "not_run":
      return `${providerName} 동기화 이력이 아직 없습니다.`;
  }
}

function getDefaultConnectorOperationNextAction(
  provider: ConnectorProvider,
  status: ConnectorOperationStatus,
) {
  const providerName = formatConnectorProvider(provider);

  switch (status) {
    case "ok":
      return `필요 시 ${providerName}만 단독 실행해 최신 상태를 갱신하세요.`;
    case "partial":
      return `${providerName} 결과 상세를 확인한 뒤 ${providerName}만 다시 실행하세요.`;
    case "setup_required":
      return `표시된 설정 항목을 보완한 뒤 ${providerName}만 다시 실행하세요.`;
    case "failed":
      return `${providerName} provider 오류 메시지를 확인하고 ${providerName}만 다시 실행하세요.`;
    case "queued":
      return "몇 분 뒤 새로고침하세요. 계속 대기 중이면 새벽 3시 자동 수집 결과를 보면 됩니다.";
    case "not_run":
      return `${providerName}만 실행해 provider별 상태를 확인하세요.`;
  }
}

export function getConnectorSyncRunErrorMessage(run: ConnectorSyncRun): string | null {
  if (run.summary === null) {
    return null;
  }

  const summary = run.summary as Record<string, unknown>;
  const error = summary.error;
  if (error && typeof error === "object" && !Array.isArray(error)) {
    const message = (error as Record<string, unknown>).message;
    return typeof message === "string" && message.length > 0 ? message : null;
  }

  return null;
}

export function getConnectorSyncRunProviderErrorMessages(run: ConnectorSyncRun): string[] {
  if (run.summary === null) {
    return [];
  }

  const providerErrors = getConnectorSyncProviderErrors(run);
  if (providerErrors === null) {
    return [];
  }

  return Object.entries(providerErrors)
    .map(([provider, error]) => formatConnectorProviderGuidanceMessage(provider, readUnknownConnectorProviderError(error)))
    .filter((message): message is string => message !== null);
}

export function getConnectorSyncProviderErrorGuidance(
  run: ConnectorSyncRun | null | undefined,
  provider: ConnectorProvider,
): ConnectorProviderErrorGuidance | null {
  const providerErrors = getConnectorSyncProviderErrors(run);
  if (providerErrors === null) {
    return null;
  }

  const error = providerErrors[provider];
  if (!error || typeof error !== "object" || Array.isArray(error)) {
    return null;
  }

  return readConnectorProviderErrorGuidance(error as Record<string, unknown>);
}

export function getConnectorSyncProviderErrorMessage(
  run: ConnectorSyncRun | undefined,
  provider: ConnectorProvider,
): string | null {
  return formatConnectorProviderErrorMessage(getConnectorSyncProviderErrorGuidance(run, provider));
}

function getConnectorSyncProviderErrors(run: ConnectorSyncRun | null | undefined) {
  if (!run || run.summary === null) {
    return null;
  }

  const summary = run.summary as Record<string, unknown>;
  const providerErrors = summary.providerErrors;
  if (!providerErrors || typeof providerErrors !== "object" || Array.isArray(providerErrors)) {
    return null;
  }

  return providerErrors as Record<string, unknown>;
}

function readUnknownConnectorProviderError(error: unknown) {
  if (!error || typeof error !== "object" || Array.isArray(error)) {
    return null;
  }

  return readConnectorProviderErrorGuidance(error as Record<string, unknown>);
}

function readConnectorProviderErrorGuidance(error: Record<string, unknown>) {
  const code = error.code;
  const operatorMessage = error.operatorMessage;
  const message = error.message;
  const nextAction = error.nextAction;
  const primary =
    typeof operatorMessage === "string" && operatorMessage.length > 0
      ? operatorMessage
      : typeof message === "string" && message.length > 0
        ? message
        : null;

  if (primary === null) {
    return null;
  }

  return {
    code: typeof code === "string" && code.length > 0 ? code : null,
    message: primary,
    nextAction: typeof nextAction === "string" && nextAction.length > 0 ? nextAction : null
  };
}

function formatConnectorProviderGuidanceMessage(
  provider: string,
  guidance: ConnectorProviderErrorGuidance | null,
) {
  const message = formatConnectorProviderErrorMessage(guidance);
  if (message === null) {
    return null;
  }

  return `${formatConnectorProvider(provider as ConnectorProvider)}: ${message}`;
}

function formatConnectorProviderErrorMessage(guidance: ConnectorProviderErrorGuidance | null) {
  if (guidance === null) {
    return null;
  }

  return guidance.nextAction ? `${guidance.message} 조치: ${guidance.nextAction}` : guidance.message;
}

export function formatConnectorProvider(provider: ConnectorProvider) {
  const labels = {
    bing: "Bing",
    cms: "CMS",
    ga4: "GA4",
    gsc: "GSC",
    pagespeed: "PageSpeed"
  } as const satisfies Record<ConnectorProvider, string>;

  return labels[provider];
}

export function formatConnectorProviders(providers: readonly ConnectorProvider[]) {
  return providers.map(formatConnectorProvider).join(", ");
}

export function formatSyncDuration(startedAt: string, endedAt: string | null) {
  if (endedAt === null) {
    return "대기 중";
  }

  const seconds = Math.max(0, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
}

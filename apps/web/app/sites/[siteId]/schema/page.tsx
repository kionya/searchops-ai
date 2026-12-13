import { formatDataSourceLabel } from "../../../../src/korean-labels";
import {
  MetricCard,
  metricGridStyle,
  mutedTextStyle,
  loadDashboardSite,
  SectionHeader
} from "../../../../src/dashboard-shell";
import {
  codeTextStyle,
  pillStyle
} from "../../../../src/dashboard-table-styles";
import {
  formatSchemaJsonLdType,
  formatSchemaPriority,
  formatSchemaRecommendationStatus,
  formatSchemaRecommendationDate,
  getSchemaRecommendationPriorityTone,
  getSchemaRecommendationStatusTone,
  getSchemaRecheckFeedback,
  getSchemaRichResultValidationFeedback,
  getSchemaWorkOrderCreateFeedback,
  loadSchemaRecommendationDashboard,
  summarizeSchemaRecommendations,
  type SchemaRecommendationTone
} from "../../../../src/schema-recommendations";
import {
  createSchemaWorkOrderAction,
  queueSchemaRichResultValidationAction,
  recheckSchemaRecommendationAction
} from "./actions";

interface SchemaPageProps {
  readonly params: Promise<{
    readonly siteId: string;
  }>;
  readonly searchParams: Promise<{
    readonly recheck?: string;
    readonly richResult?: string;
    readonly jobId?: string;
    readonly recommendationId?: string;
    readonly schema?: string;
    readonly workOrderId?: string;
  }>;
}

export default async function SchemaPage({ params, searchParams }: SchemaPageProps) {
  const { siteId } = await params;
  const site = await loadDashboardSite(siteId);
  const createSearchParams = await searchParams;
  const dashboard = await loadSchemaRecommendationDashboard(site);
  const summary = summarizeSchemaRecommendations(dashboard);
  const createFeedback = getSchemaWorkOrderCreateFeedback(
    createSearchParams.schema,
    createSearchParams.workOrderId,
    createSearchParams.recommendationId,
  );
  const recheckFeedback = getSchemaRecheckFeedback(
    createSearchParams.recheck,
    createSearchParams.workOrderId,
    createSearchParams.recommendationId,
  );
  const richResultFeedback = getSchemaRichResultValidationFeedback(
    createSearchParams.richResult,
    createSearchParams.jobId,
    createSearchParams.recommendationId,
  );

  return (
    <section aria-labelledby="schema-recommendation-heading">
      <SectionHeader
        description="크롤링된 페이지 스냅샷에서 생성한 결정론적 JSON-LD 추천을 실행 가능한 작업 지시서로 전환합니다."
        eyebrow="스키마"
        title="JSON-LD 추천"
      />
      <div style={metricGridStyle}>
        <MetricCard label="추천" value={String(summary.total)} />
        <MetricCard label="열림" value={String(summary.open)} />
        <MetricCard label="전환됨" value={String(summary.converted)} />
        <MetricCard label="해결됨" value={String(summary.resolved)} />
      </div>
      <SchemaWorkOrderPanel
        createFeedback={createFeedback}
        recheckFeedback={recheckFeedback}
        richResultFeedback={richResultFeedback}
      />
      <section aria-label="스키마 추천" className="searchops-table-section">
        <header className="searchops-table-head">
          <div>
            <h3 id="schema-recommendation-heading" style={{ fontSize: 18, margin: 0 }}>
              추천 대기열
            </h3>
            <p style={{ ...mutedTextStyle, fontSize: 14, marginTop: 6 }}>
              필수 JSON-LD 필드 {summary.totalRequiredFields}개를 추적 중이며, 높은 우선순위 추천은 {summary.highPriority}개입니다.
            </p>
            {dashboard.errorMessage ? (
              <p style={{ color: "#b91c1c", fontSize: 14, margin: "6px 0 0" }}>
                API 연결 실패: {dashboard.errorMessage}
              </p>
            ) : null}
          </div>
          <span
            style={{
              ...pillStyle,
              background: dashboard.source !== "fixture" ? "#ecfdf5" : "#eef2ff",
              color: dashboard.source !== "fixture" ? "#047857" : "#3730a3"
            }}
          >
            {formatDataSourceLabel(dashboard.source)}
          </span>
        </header>
        <div className="searchops-table-scroll">
          <table className="searchops-table" style={{ minWidth: 1080 }}>
            <thead>
              <tr>
                <th>URL</th>
                <th>유형</th>
                <th>우선순위</th>
                <th>상태</th>
                <th>필수 필드</th>
                <th>근거</th>
                <th>작업 지시서</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.recommendations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="searchops-muted">
                    아직 스키마 추천이 없습니다.
                  </td>
                </tr>
              ) : (
                dashboard.recommendations.map((recommendation) => {
                  const createAction = createSchemaWorkOrderAction.bind(null, siteId, recommendation.id);
                  const richResultAction = queueSchemaRichResultValidationAction.bind(null, siteId, recommendation.id);
                  const recheckAction = recheckSchemaRecommendationAction.bind(null, siteId, recommendation);

                  return (
                    <tr key={recommendation.id}>
                      <td>
                        <strong>{recommendation.pageUrl}</strong>
                        <span style={{ ...codeTextStyle, color: "var(--so-muted)", display: "block", marginTop: 3 }}>
                          {recommendation.id}
                        </span>
                      </td>
                      <td>
                        <strong>{formatSchemaJsonLdType(recommendation.type)}</strong>
                        <span style={{ color: "var(--so-muted)", display: "block", fontSize: 14, marginTop: 3 }}>
                          {formatSchemaRecommendationDate(recommendation.updatedAt)}
                        </span>
                      </td>
                      <td>
                        <TonePill
                          label={formatSchemaPriority(recommendation.priority)}
                          tone={getSchemaRecommendationPriorityTone(recommendation.priority)}
                        />
                      </td>
                      <td>
                        <TonePill
                          label={formatSchemaRecommendationStatus(recommendation.status)}
                          tone={getSchemaRecommendationStatusTone(recommendation.status)}
                        />
                      </td>
                      <td>
                        <FieldList values={recommendation.requiredFields} />
                      </td>
                      <td>
                        <span>{recommendation.reason}</span>
                        <span style={{ color: "var(--so-muted)", display: "block", fontSize: 14, marginTop: 5 }}>
                          감지됨: {recommendation.evidence.observedTypes.join(", ") || "없음"}
                        </span>
                      </td>
                      <td>
                        {recommendation.status === "resolved" || recommendation.status === "dismissed" ? (
                          <span style={{ color: "var(--so-muted)" }}>
                            {recommendation.status === "resolved" ? "해결됨" : "조치 없음"}
                          </span>
                        ) : (
                          <span style={actionStackStyle}>
                            {recommendation.status === "open" ? (
                              <form action={createAction}>
                                <button style={createButtonStyle} type="submit">
                                  작업 지시서 생성
                                </button>
                              </form>
                            ) : null}
                            <form action={recheckAction}>
                              <button style={secondaryButtonStyle} type="submit">
                                재검수
                              </button>
                            </form>
                            <form action={richResultAction}>
                              <button style={secondaryButtonStyle} type="submit">
                                Rich result 검증
                              </button>
                            </form>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section aria-label="JSON-LD 초안 미리보기" className="searchops-table-section">
        <header className="searchops-table-head">
          <div>
            <h3 style={{ fontSize: 18, margin: 0 }}>JSON-LD 초안 미리보기</h3>
            <p style={{ ...mutedTextStyle, fontSize: 14, marginTop: 6 }}>
              결정론적 초안은 개발자와 콘텐츠 검토자가 참고할 구현 자료로 보관됩니다.
            </p>
          </div>
        </header>
        <div style={previewGridStyle}>
          {dashboard.recommendations.slice(0, 2).map((recommendation) => (
            <article key={`${recommendation.id}-preview`} style={previewCardStyle}>
              <div style={previewHeaderStyle}>
                <strong>{formatSchemaJsonLdType(recommendation.type)}</strong>
                <TonePill
                  label={formatSchemaPriority(recommendation.priority)}
                  tone={getSchemaRecommendationPriorityTone(recommendation.priority)}
                />
              </div>
              <pre style={jsonPreviewStyle}>
                {JSON.stringify(recommendation.jsonLd, null, 2)}
              </pre>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function SchemaWorkOrderPanel({
  createFeedback,
  recheckFeedback,
  richResultFeedback
}: {
  readonly createFeedback: ReturnType<typeof getSchemaWorkOrderCreateFeedback>;
  readonly recheckFeedback: ReturnType<typeof getSchemaRecheckFeedback>;
  readonly richResultFeedback: ReturnType<typeof getSchemaRichResultValidationFeedback>;
}) {
  return (
    <section aria-label="스키마 작업 지시서 전환" style={conversionPanelStyle}>
      <div>
        <h3 style={{ fontSize: 18, margin: 0 }}>작업 지시서로 전환</h3>
        <p style={{ ...mutedTextStyle, fontSize: 14, marginTop: 6 }}>
          열린 스키마 추천은 결정론적 구현 작업으로 전환할 수 있습니다.
        </p>
        {createFeedback ? (
          <p style={{ ...feedbackStyle[createFeedback.tone], margin: "10px 0 0" }}>
            {createFeedback.message}
          </p>
        ) : null}
        {recheckFeedback ? (
          <p style={{ ...feedbackStyle[recheckFeedback.tone], margin: "10px 0 0" }}>
            {recheckFeedback.message}
          </p>
        ) : null}
        {richResultFeedback ? (
          <p style={{ ...feedbackStyle[richResultFeedback.tone], margin: "10px 0 0" }}>
            {richResultFeedback.message}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function FieldList({ values }: { readonly values: readonly string[] }) {
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {values.map((value) => (
        <span key={value} style={{ ...pillStyle, background: "#f8fafc", color: "var(--so-muted)" }}>
          {value}
        </span>
      ))}
    </span>
  );
}

function TonePill({
  label,
  tone
}: {
  readonly label: string;
  readonly tone: SchemaRecommendationTone;
}) {
  const toneStyle = {
    good: { background: "#ecfdf5", color: "#047857" },
    neutral: { background: "#fff7ed", color: "#c2410c" },
    risk: { background: "#fef2f2", color: "#b91c1c" }
  }[tone];

  return <span style={{ ...pillStyle, ...toneStyle }}>{label}</span>;
}

const conversionPanelStyle = {
  border: "1px solid #dbe4ef",
  borderRadius: 8,
  marginTop: 14,
  padding: 16
} as const;

const createButtonStyle = {
  background: "#2563eb",
  border: 0,
  borderRadius: 8,
  color: "#ffffff",
  cursor: "pointer",
  fontSize: 14,
  fontWeight: 600,
  minHeight: 38,
  padding: "9px 12px"
} as const;

const secondaryButtonStyle = {
  background: "#f8fafc",
  border: "1px solid #dbe4ef",
  borderRadius: 8,
  color: "var(--so-ink)",
  cursor: "pointer",
  fontSize: 14,
  fontWeight: 600,
  minHeight: 38,
  padding: "9px 12px"
} as const;

const actionStackStyle = {
  alignItems: "start",
  display: "flex",
  flexWrap: "wrap",
  gap: 8
} as const;

const previewGridStyle = {
  display: "grid",
  gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
  padding: 16
} as const;

const previewCardStyle = {
  background: "#ffffff",
  border: "1px solid #dbe4ef",
  borderRadius: 8,
  minWidth: 0,
  padding: 14
} as const;

const previewHeaderStyle = {
  alignItems: "center",
  display: "flex",
  gap: 8,
  justifyContent: "space-between"
} as const;

const jsonPreviewStyle = {
  ...codeTextStyle,
  background: "#0f172a",
  borderRadius: 8,
  color: "#e2e8f0",
  lineHeight: 1.45,
  margin: "12px 0 0",
  maxHeight: 320,
  overflow: "auto",
  padding: 12,
  whiteSpace: "pre-wrap"
} as const;

const feedbackStyle = {
  info: {
    color: "#3730a3",
    fontSize: 14
  },
  success: {
    color: "#047857",
    fontSize: 14
  },
  warning: {
    color: "#b91c1c",
    fontSize: 14
  }
} as const;

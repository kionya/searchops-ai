import { formatDataSourceLabel } from "../../../src/korean-labels";
import Link from "next/link";

import {
  AppWorkspaceFrame,
  MetricCard,
  metricGridStyle,
  mutedTextStyle,
  SectionHeader,
} from "../../../src/dashboard-shell";
import {
  pillStyle
} from "../../../src/dashboard-table-styles";
import {
  formatReadinessCategory,
  formatReadinessStatus,
  getReadinessTone,
  groupReadinessByCategory,
  loadOperationalReadiness,
  type OperationalReadinessCategory,
  type OperationalReadinessLoadStatus,
  type OperationalReadinessTone,
  readinessUnavailableMessages,
} from "../../../src/operational-readiness";
import { getCurrentProviderUser } from "../../../src/provider-accounts";

export const dynamic = "force-dynamic";

export default async function OperationalReadinessPage() {
  let context;
  try {
    context = await getCurrentProviderUser();
  } catch {
    return <OperationalReadinessUnavailable status="authorization_unavailable" />;
  }

  const dashboard = await loadOperationalReadiness(context);
  if (dashboard.readiness === null) {
    return <OperationalReadinessUnavailable status={dashboard.status} />;
  }
  const { readiness } = dashboard;
  const grouped = groupReadinessByCategory(readiness.items);

  return (
    <AppWorkspaceFrame
      actions={
        <Link className="searchops-button secondary" href="/ops">
          운영 콘솔로
        </Link>
      }
      description="Phase 6-11과 제품화 잔여 항목을 provider credential, 운영 자동화, 문서, 수동 정책 확정 상태로 추적합니다."
      eyebrow="Operations"
      title="출시 준비도"
    >
      <section aria-labelledby="readiness-heading">
        <SectionHeader
          description="Phase 6-11과 제품화 잔여 항목을 provider credential, 운영 자동화, 문서, 수동 정책 확정 상태로 추적합니다."
          eyebrow="운영"
          title="출시 준비도"
        />
        <div style={metricGridStyle}>
          <MetricCard label="전체 항목" value={String(readiness.summary.total)} />
          <MetricCard label="설정됨" value={String(readiness.summary.configured + readiness.summary.ready)} />
          <MetricCard label="프로비저닝 필요" value={String(readiness.summary.needsProvisioning)} />
          <MetricCard label="수동 후속" value={String(readiness.summary.manualFollowup)} />
        </div>

        <section aria-label="출시 준비도 요약" className="searchops-table-section">
          <header className="searchops-table-head">
            <div>
              <h3 id="readiness-heading" style={{ fontSize: 18, margin: 0 }}>
                남은 작업 추적
              </h3>
              <p style={{ ...mutedTextStyle, fontSize: 14, marginTop: 6 }}>
                생성 시각: {readiness.generatedAt.replace("T", " ").slice(0, 16)}
              </p>
            </div>
            <span
              style={{
                ...pillStyle,
                background: dashboard.source !== "fixture" ? "#ecfdf5" : "#eef2ff",
                color: dashboard.source !== "fixture" ? "#047857" : "#3730a3",
              }}
            >
              {formatDataSourceLabel(dashboard.source)}
            </span>
          </header>

          <div style={categoryGridStyle}>
            {Object.entries(grouped).map(([category, items]) => (
              <article key={category} style={categoryCardStyle}>
                <h4 style={{ fontSize: 16, margin: 0 }}>
                  {formatReadinessCategory(category as OperationalReadinessCategory)}
                </h4>
                <p style={{ ...mutedTextStyle, fontSize: 14, marginTop: 4 }}>
                  {items.length}개 항목
                </p>
              </article>
            ))}
          </div>
        </section>

        <section aria-label="출시 준비도 상세" className="searchops-table-section">
          <header className="searchops-table-head">
            <div>
              <h3 style={{ fontSize: 18, margin: 0 }}>상세 항목</h3>
              <p style={{ ...mutedTextStyle, fontSize: 14, marginTop: 6 }}>
                실제 credential 값은 표시하지 않고, 필요한 env key와 다음 조치만 보여줍니다.
              </p>
            </div>
          </header>
          <div className="searchops-table-scroll">
            <table className="searchops-table" style={{ minWidth: 1080 }}>
              <thead>
                <tr>
                  <th>범주</th>
                  <th>항목</th>
                  <th>상태</th>
                  <th>필요 env</th>
                  <th>다음 조치</th>
                </tr>
              </thead>
              <tbody>
                {readiness.items.map((item) => (
                  <tr key={item.id}>
                    <td>{formatReadinessCategory(item.category)}</td>
                    <td>
                      <strong>{item.title}</strong>
                      <span style={{ color: "var(--so-muted)", display: "block", fontSize: 14, marginTop: 3 }}>
                        {item.summary}
                      </span>
                    </td>
                    <td>
                      <ReadinessStatusPill
                        label={formatReadinessStatus(item.status)}
                        tone={getReadinessTone(item.status)}
                      />
                    </td>
                    <td className="searchops-code">
                      {item.envKeys.length === 0 ? "정책 확정" : item.envKeys.join(", ")}
                    </td>
                    <td>{item.nextAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    </AppWorkspaceFrame>
  );
}

function OperationalReadinessUnavailable({
  status,
}: {
  readonly status: Exclude<OperationalReadinessLoadStatus, "ready">;
}) {
  return (
    <AppWorkspaceFrame
      actions={
        <Link className="searchops-button secondary" href="/ops">
          운영 콘솔로
        </Link>
      }
      description="현재 출시 준비도 데이터를 표시할 수 없습니다."
      eyebrow="Operations"
      title="출시 준비도"
    >
      <section aria-live="polite" role="status" className="searchops-table-section">
        <header className="searchops-table-head">
          <div>
            <h3 style={{ fontSize: 18, margin: 0 }}>출시 준비도 확인 불가</h3>
            <p style={{ color: "#b91c1c", fontSize: 14, margin: "8px 0 0" }}>
              {readinessUnavailableMessages[status]}
            </p>
          </div>
        </header>
      </section>
    </AppWorkspaceFrame>
  );
}

function ReadinessStatusPill({
  label,
  tone,
}: {
  readonly label: string;
  readonly tone: OperationalReadinessTone;
}) {
  const toneStyle = {
    good: { background: "#ecfdf5", color: "#047857" },
    neutral: { background: "#fff7ed", color: "#c2410c" },
    risk: { background: "#fef2f2", color: "#b91c1c" },
  }[tone];

  return <span style={{ ...pillStyle, ...toneStyle }}>{label}</span>;
}

const categoryGridStyle = {
  display: "grid",
  gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  padding: 16,
} as const;

const categoryCardStyle = {
  background: "#ffffff",
  border: "1px solid #dbe4ef",
  borderRadius: 8,
  padding: 14,
} as const;

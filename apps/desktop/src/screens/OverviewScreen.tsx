import { useEffect, useRef, useState } from "react";
import { ipc, isObsoleteResponse, revisionTracker, subscribeToChanges } from "../ipc";
import { useI18n, type MessageKey } from "../i18n";
import type { ConnectionDto, ConnectionList, MetricDto, OverviewDto, Provider } from "../generated/contracts";
import MetricValue from "../components/MetricValue";
import { DATASET_HEALTH_LABELS, LIFECYCLE_LABELS, PROVIDER_LABELS } from "../components/connectionLabels";

const REPORTING_ZONE = "UTC";
const CAPACITY = [
  { provider: "openrouter", metric: "remaining", unit: "money", label: "overview.capacity.balance", hint: "overview.capacity.balanceHint" },
  { provider: "kimi", metric: "quota_remaining", unit: "ratio", label: "overview.capacity.quota", hint: "overview.capacity.quotaHint" },
] as const satisfies ReadonlyArray<{ provider: Provider; metric: string; unit: MetricDto["unit"]["kind"]; label: MessageKey; hint: MessageKey }>;

const DETAIL_LABELS: Record<string, MessageKey> = {
  tokens: "overview.metric.tokens",
  recorded_tokens: "overview.metric.recordedTokens",
  quota_remaining: "overview.metric.quotaRemaining",
  quota_consumed: "overview.metric.quotaConsumed",
  spend: "overview.metric.spend",
  remaining: "overview.capacity.balance",
  total_credits: "overview.metric.totalCredits",
  total_usage: "overview.metric.totalCreditUsage",
};

type Capacity = (typeof CAPACITY)[number];
type Attention = { id: string; title: string; reason: MessageKey; priority: number };

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function connectionAttention(connection: ConnectionDto): Attention[] {
  const item = (reason: MessageKey, priority: number): Attention => ({
    id: connection.connection_id, title: connection.alias, reason, priority,
  });
  if (connection.lifecycle !== "active") {
    return [item(LIFECYCLE_LABELS[connection.lifecycle], connection.lifecycle === "needs_credentials" || connection.lifecycle === "deletion_pending" ? 0 : 3)];
  }
  const health = connection.datasets.map((dataset) => dataset.health);
  if (health.includes("authentication_required")) return [item(DATASET_HEALTH_LABELS.authentication_required, 0)];
  if (health.includes("permission_required")) return [item(DATASET_HEALTH_LABELS.permission_required, 0)];
  const failure = health.find((state) => state !== "success" && state !== "running" && state !== "not_queried");
  if (failure) return [item(DATASET_HEALTH_LABELS[failure], 1)];
  if (health.includes("running")) return [item(DATASET_HEALTH_LABELS.running, 3)];
  return [];
}

function CapacityCard({ kind, metric, showScope = false }: { kind: Capacity; metric?: MetricDto; showScope?: boolean }) {
  const { t, formatDateTime } = useI18n();
  const hasValue = metric?.value != null && metric.availability !== "unsupported";
  const stale = hasValue && metric.freshness === "stale";
  const state = !hasValue ? "overview.capacity.unavailable" : stale ? "common.freshness.stale" : "overview.capacity.observed";
  return (
    <article className="capacity-card">
      <div className="capacity-meta">
        <p className="provider-label"><span className="provider-mark" aria-hidden="true">{kind.provider === "kimi" ? "K" : "OR"}</span>{t(PROVIDER_LABELS[kind.provider])}</p>
        <span className="status-pill" data-tone={stale ? "warning" : hasValue ? "accent" : "neutral"}>{t(state)}</span>
      </div>
      <h3>{t(kind.label)}</h3>
      <div className="capacity-reading" data-available={hasValue}>
        {hasValue ? <MetricValue metric={metric} /> : <span aria-hidden="true">—</span>}
      </div>
      <p className="capacity-context note">{hasValue ? t(metric.provenance === "synthetic" ? "overview.capacity.synthetic" : "overview.capacity.unreconciled") : t(kind.hint)}</p>
      {showScope && metric ? <p className="note capacity-scope">{t("overview.capacity.scope", { scope: metric.scope_id })}</p> : null}
      <p className="capacity-time note">
        {hasValue ? t("overview.capacity.updated", { at: formatDateTime(new Date(metric.observed_at), REPORTING_ZONE) }) : t("overview.capacity.noUpdate")}
        {hasValue && metric.source_as_of && metric.source_as_of !== metric.observed_at ? (
          <small>{t("overview.metric.sourceAsOf", { at: formatDateTime(new Date(metric.source_as_of), REPORTING_ZONE) })}</small>
        ) : null}
      </p>
    </article>
  );
}
export default function OverviewScreen({ onConnections, onActivity }: { onConnections?: (setup?: boolean) => void; onActivity?: () => void }) {
  const { t } = useI18n();
  const [overview, setOverview] = useState<OverviewDto | null>(null);
  const [connections, setConnections] = useState<ConnectionList | null>(null);
  const [failed, setFailed] = useState(false);
  const readGeneration = useRef(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const generation = ++readGeneration.current;
      const today = todayUtc();
      try {
        const [connectionList, nextOverview] = await Promise.all([
          ipc.listConnections(),
          ipc.getOverview({
            start_date: today,
            end_date: today,
            reporting_zone: REPORTING_ZONE,
          }),
        ]);
        if (!alive || generation !== readGeneration.current) return;
        const observed = revisionTracker.observed();
        if (
          isObsoleteResponse(connectionList.data_revision, observed) ||
          isObsoleteResponse(nextOverview.summary.data_revision, observed)
        ) {
          return;
        }
        revisionTracker.observe(connectionList.data_revision);
        revisionTracker.observe(nextOverview.summary.data_revision);
        setConnections(connectionList);
        setOverview(nextOverview);
        setFailed(false);
      } catch {
        if (alive && generation === readGeneration.current) setFailed(true);
      }
    };
    let unsubscribe: (() => Promise<void>) | undefined;
    void subscribeToChanges(revisionTracker, () => {
      void load();
    })
      .then((release) => {
        if (alive) unsubscribe = release;
        else void release();
      })
      .catch(() => {
        // The change channel is optional: without it the last read stays on
        // screen (the tests exercise this fallback explicitly).
      });
    void load();
    return () => {
      alive = false;
      void unsubscribe?.();
    };
  }, []);

  const list = connections?.connections ?? [];
  // MetricDto does not expose a connection join. Label the known capacity
  // kinds by provider, not by a guessed alias or parsed opaque scope id.
  const groups = CAPACITY.map((kind) => ({
    kind,
    metrics: (overview?.metrics ?? []).filter((metric) =>
      metric.metric_id === kind.metric && metric.unit.kind === kind.unit && metric.product_id !== "key-budget" && metric.availability !== "unsupported"
    ),
  }));
  const attention = list.flatMap(connectionAttention);
  for (const { kind, metrics } of groups) {
    const stale = metrics.some((metric) => metric.freshness === "stale" && metric.value !== null);
    const zero = metrics.some((metric) => metric.freshness === "current" && metric.value !== null && /^0(?:\.0+)?$/.test(metric.value));
    const missing = !metrics.length || metrics.some((metric) => metric.value === null);
    if (zero || stale || missing) {
      attention.push({
        id: `capacity-${kind.provider}`, title: t(PROVIDER_LABELS[kind.provider]),
        reason: zero ? "overview.attention.shortfall" : stale ? "overview.attention.stale" : kind.hint,
        priority: zero ? 1 : stale ? 2 : 4,
      });
    }
  }
  attention.sort((a, b) => a.priority - b.priority);

  return (
    <section className="panel workspace-page" aria-labelledby="overview-heading">
      <div className="page-heading">
        <div>
          <h2 id="overview-heading">{t("nav.overview")}</h2>
          <p className="note">{t("overview.intro")}</p>
        </div>
        {onActivity && overview && list.length > 0 ? <button type="button" onClick={onActivity}>{t("overview.action.activity")} <span aria-hidden="true">↗</span></button> : null}
      </div>
      {!overview || !connections ? (
        failed ? <p role="alert" className="error">{t("overview.error.statusUnavailable")}</p> : <p role="status" className="empty">{t("common.loading")}</p>
      ) : (
        <>
          {failed ? <p role="alert" className="error">{t("overview.error.lastGood")}</p> : null}
          {list.length === 0 ? (
            <div className="empty workspace-empty">
              <h3>{t("overview.empty.heading")}</h3>
              <p className="note">{t("overview.empty.body")}</p>
              {onConnections ? <button type="button" className="button-primary" onClick={() => onConnections(true)}>{t("overview.action.connect")}</button> : null}
            </div>
          ) : (
            <>
              <section aria-labelledby="capacity-heading">
                <h3 className="section-label" id="capacity-heading">{t("overview.capacity.heading")}</h3>
                <div className="capacity-grid">
                  {groups.flatMap(({ kind, metrics }) => metrics.length
                    ? metrics.map((metric) => <CapacityCard key={kind.metric + metric.scope_id} kind={kind} metric={metric} showScope={metrics.length > 1} />)
                    : [<CapacityCard key={kind.metric} kind={kind} />]
                  )}
                </div>
              </section>
              <section className="attention-panel" aria-labelledby="attention-heading">
                <div className="section-heading">
                  <h3 id="attention-heading">{t("overview.attention.heading")}</h3>
                  {onConnections ? <button type="button" onClick={() => onConnections()}>{t("overview.action.manage")}</button> : null}
                </div>
                {attention.length ? (
                  <ul className="attention-list">
                    {attention.map(({ id, title, reason, priority }) => (
                      <li key={id}><span className="attention-dot" data-priority={priority} aria-hidden="true" /><strong>{title}</strong><span>{t(reason)}</span></li>
                    ))}
                  </ul>
                ) : <p className="note">{t("overview.attention.clear")}</p>}
              </section>
            </>
          )}
          <details className="technical-details">
            <summary>{t("overview.details")}</summary>
            <dl className="metric-list"><div className="metric-row"><dt>{t("overview.status.dataRevision")}</dt><dd>{overview.summary.data_revision}</dd></div></dl>
            {overview.metrics.length > 0 ? (
              <div className="section-card overview-details-card">
                <h3>{t("overview.details.otherMetrics")}</h3>
                <dl className="metric-list">
                  {overview.metrics.map((metric) => (
                    <div className="metric-row" key={`${metric.scope_id}-${metric.product_id}-${metric.metric_id}`}>
                      <dt>{metric.metric_id === "remaining" && metric.product_id === "key-budget"
                        ? t("connections.dataset.keyBudget")
                        : DETAIL_LABELS[metric.metric_id] ? t(DETAIL_LABELS[metric.metric_id]) : metric.metric_id}</dt>
                      <dd>
                        <MetricValue metric={metric} />
                        {metric.freshness === "stale" ? <> <span className="freshness-badge">{t("common.freshness.stale")}</span></> : null}
                        <small className="metric-timestamps">{t("overview.capacity.scope", { scope: metric.scope_id })}</small>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </details>
        </>
      )}
    </section>
  );
}

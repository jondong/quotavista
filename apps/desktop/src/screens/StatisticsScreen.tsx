import { useEffect, useRef, useState } from "react";
import {
  ipc,
  isObsoleteResponse,
  revisionTracker,
  subscribeToChanges,
} from "../ipc";
import { useI18n, type MessageKey } from "../i18n";
import type {
  CoverageDto,
  Grain,
  StatisticsDto,
  StatisticsPoint,
} from "../generated/contracts";
import MetricValue, { REASON_KEYS, ReasonText } from "../components/MetricValue";

// The prototype reports in UTC until P1-10 wires the persisted reporting zone.
const REPORTING_ZONE = "UTC";

type Preset =
  | "today"
  | "yesterday"
  | "thisWeek"
  | "lastWeek"
  | "thisMonth"
  | "last7"
  | "last30"
  | "custom";

const PRESETS: Preset[] = [
  "today",
  "yesterday",
  "thisWeek",
  "lastWeek",
  "thisMonth",
  "last7",
  "last30",
  "custom",
];

const PRESET_LABELS: Record<Preset, MessageKey> = {
  today: "statistics.filter.today",
  yesterday: "statistics.filter.yesterday",
  thisWeek: "statistics.filter.thisWeek",
  lastWeek: "statistics.filter.lastWeek",
  thisMonth: "statistics.filter.thisMonth",
  last7: "statistics.filter.last7",
  last30: "statistics.filter.last30",
  custom: "statistics.filter.custom",
};

const PLAN_METRIC_LABELS: Record<string, MessageKey> = {
  recorded_tokens: "statistics.plans.recordedTokens",
  tokens: "statistics.plans.tokens",
  quota_remaining: "statistics.plans.quotaRemaining",
  quota_consumed: "statistics.plans.quotaConsumed",
  spend: "statistics.plans.spend",
};

const PLAN_METRIC_ORDER = [
  "recorded_tokens",
  "tokens",
  "quota_remaining",
  "quota_consumed",
  "spend",
];

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

// Monday of the ISO week containing the UTC date.
function mondayOf(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  const daysSinceMonday = (parsed.getUTCDay() + 6) % 7;
  return addDays(date, -daysSinceMonday);
}

function monthStart(date: string): string {
  return `${date.slice(0, 8)}01`;
}

function presetRange(preset: Preset, today: string): { start: string; end: string } | null {
  switch (preset) {
    case "today":
      return { start: today, end: today };
    case "yesterday":
      return { start: addDays(today, -1), end: addDays(today, -1) };
    case "thisWeek":
      return { start: mondayOf(today), end: today };
    case "lastWeek": {
      const monday = mondayOf(today);
      return { start: addDays(monday, -7), end: addDays(monday, -1) };
    }
    case "thisMonth":
      return { start: monthStart(today), end: today };
    case "last7":
      return { start: addDays(today, -6), end: today };
    case "last30":
      return { start: addDays(today, -29), end: today };
    case "custom":
      return null;
  }
}

function pointValue(point: StatisticsPoint): string | null {
  const metric = point.metrics.find((entry) => entry.metric_id === "recorded_tokens");
  return metric?.value ?? null;
}

const COVERAGE_KEYS: Record<string, MessageKey> = {
  complete: "statistics.coverage.complete",
  partial: "statistics.coverage.partial",
  missing: "statistics.coverage.missing",
  unsupported: "statistics.coverage.unsupported",
};

// First non-complete coverage row the backend attached to a point, if any.
function pointCoverage(point: StatisticsPoint): CoverageDto | undefined {
  return point.coverage.find((row) => row.status !== "complete");
}

// Calendar date that begins the bucket, in the bucket's own zone. A plain UTC
// slice would show the wrong date for zones east of UTC.
function pointLabel(point: StatisticsPoint): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: point.zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(point.interval.start));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * Compact BigInt axis tick label for chart scale ticks only (e.g. 1.3M, 642.1K,
 * 1B). Rounds half-up to the nearest tenth and normalizes unit-carry rollovers
 * (e.g. 999,950 -> 1M). Totals, interactive hover readouts, and accessible
 * captions always display the exact unrounded backend value.
 */
export function formatCompactAxis(value: bigint): string {
  if (value < 1_000n) return value.toString();
  const units: ReadonlyArray<{ threshold: bigint; suffix: string }> = [
    { threshold: 1_000n, suffix: "K" },
    { threshold: 1_000_000n, suffix: "M" },
    { threshold: 1_000_000_000n, suffix: "B" },
    { threshold: 1_000_000_000_000n, suffix: "T" },
  ];
  let unitIndex = 0;
  while (unitIndex + 1 < units.length && value >= units[unitIndex + 1].threshold) {
    unitIndex += 1;
  }
  while (unitIndex < units.length) {
    const { threshold, suffix } = units[unitIndex];
    const roundedTenths = (value * 10n + threshold / 2n) / threshold;
    if (roundedTenths >= 10_000n && unitIndex + 1 < units.length) {
      unitIndex += 1;
      continue;
    }
    const whole = roundedTenths / 10n;
    const frac = roundedTenths % 10n;
    return frac === 0n ? `${whole}${suffix}` : `${whole}.${frac}${suffix}`;
  }
  return value.toString();
}

/** Path for a flat-bottom bar with crisp rounded top corners. */
function roundedTopBarPath(x: number, y: number, width: number, height: number, radius: number): string {
  if (height <= 0) return `M${x} ${y}h${width}`;
  const r = Math.min(radius, width / 2, height);
  const right = x + width;
  const bottom = y + height;
  return [
    `M${x} ${bottom}`,
    `V${y + r}`,
    `Q${x} ${y} ${x + r} ${y}`,
    `H${right - r}`,
    `Q${right} ${y} ${right} ${y + r}`,
    `V${bottom}`,
    "Z",
  ].join(" ");
}

function LaneChart({
  lane,
  laneIndex,
  grainLabel,
}: {
  lane: { zone: string; points: StatisticsPoint[] };
  laneIndex: number;
  grainLabel: string;
}) {
  const { t, formatTokens } = useI18n();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const values = lane.points.map(pointValue);
  const known = values.filter((value): value is string => value !== null);
  const coverageOf = lane.points.map(pointCoverage);
  const descriptionId = `statistics-chart-description-${laneIndex}`;

  if (known.length === 0) {
    return (
      <div className="statistics-lane-body">
        <div className="statistics-lane-header">
          <h3>{t("statistics.series.zoneLane", { zone: lane.zone })}</h3>
        </div>
        <p id={descriptionId} className="chart-empty">
          {t("statistics.chart.empty")}
        </p>
      </div>
    );
  }

  const labels = lane.points.map(pointLabel);
  const sameYear = labels.every((label) => label.slice(0, 4) === labels[0]?.slice(0, 4));
  const shortTickLabels = sameYear && labels.length > 4;
  const labelStride = labels.length > 14 ? Math.ceil(labels.length / 7) : labels.length > 8 ? 2 : 1;

  const max = known.reduce((a, b) => (BigInt(a) > BigInt(b) ? a : b));
  const maxBig = BigInt(max);
  const midBig = maxBig / 2n;

  const svgWidth = 720;
  const svgHeight = 184;
  const padLeft = maxBig > 0n ? 52 : 16;
  const padRight = 16;
  const padTop = 12;
  const padBottom = 26;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const plotBottom = padTop + plotHeight;
  const slotWidth = plotWidth / Math.max(lane.points.length, 1);
  const barWidth = Math.min(46, Math.max(10, slotWidth * 0.48));
  const gradId = `qv-bar-grad-${laneIndex}`;
  const stripeId = `qv-bar-stripe-${laneIndex}`;

  const activePoint =
    activeIndex !== null && activeIndex >= 0 && activeIndex < lane.points.length
      ? lane.points[activeIndex]
      : null;
  const activeValue = activeIndex !== null ? values[activeIndex] : null;
  const activeCoverage = activeIndex !== null ? coverageOf[activeIndex] : undefined;

  const formatCoverageDetail = (coverage: CoverageDto | undefined): string | null => {
    if (!coverage) return null;
    const statusKey = COVERAGE_KEYS[coverage.status];
    const status = statusKey ? t(statusKey) : coverage.status;
    const reasonKey = coverage.reason ? REASON_KEYS[coverage.reason] : undefined;
    const reason = coverage.reason ? (reasonKey ? t(reasonKey) : coverage.reason) : null;
    return reason ? `${status} — ${reason}` : status;
  };

  return (
    <div className="statistics-lane-body">
      <div className="statistics-lane-header">
        <h3>{t("statistics.series.zoneLane", { zone: lane.zone })}</h3>
        <div className="chart-readout">
          {activePoint && activeIndex !== null ? (
            <span className="chart-readout-active">
              <span>{labels[activeIndex]}</span>
              <span aria-hidden="true">·</span>
              <span>
                {activeValue === null ? t("common.value.unknown") : formatTokens(activeValue)}
              </span>
              {activeCoverage ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatCoverageDetail(activeCoverage)}</span>
                </>
              ) : null}
            </span>
          ) : (
            <span className="chart-legend" aria-hidden="true">
              <span className="legend-item">
                <span className="legend-swatch legend-swatch-complete" />
                {t("statistics.chart.legendComplete")}
              </span>
              {coverageOf.some((item) => item && item.status !== "missing") ? (
                <span className="legend-item">
                  <span className="legend-swatch legend-swatch-partial" />
                  {t("statistics.chart.legendPartial")}
                </span>
              ) : null}
              {values.some((v) => v === null) ? (
                <span className="legend-item">
                  <span className="legend-swatch legend-swatch-unavailable" />
                  {t("statistics.chart.legendUnavailable")}
                </span>
              ) : null}
            </span>
          )}
        </div>
      </div>

      <figure className="statistics-chart">
        <svg
          role="img"
          aria-label={t("statistics.chart.label", { grain: grainLabel })}
          aria-describedby={descriptionId}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          onMouseLeave={() => setActiveIndex(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-chart-bar-top)" />
              <stop offset="100%" stopColor="var(--color-chart-bar-bottom)" />
            </linearGradient>
            <pattern
              id={stripeId}
              width="6"
              height="6"
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="var(--color-chart-partial-stripe)"
                strokeWidth="2.5"
              />
            </pattern>
          </defs>

          {/* Horizontal dashed scale gridlines (never label baseline "0" to avoid claiming zero for gaps). */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={svgWidth - padRight}
            y2={padTop}
            className="chart-grid-line"
          />
          <line
            x1={padLeft}
            y1={padTop + plotHeight / 2}
            x2={svgWidth - padRight}
            y2={padTop + plotHeight / 2}
            className="chart-grid-line"
          />
          <line
            x1={padLeft}
            y1={plotBottom}
            x2={svgWidth - padRight}
            y2={plotBottom}
            className="chart-baseline"
          />

          {maxBig > 0n ? (
            <>
              <text x={padLeft - 8} y={padTop + 4} textAnchor="end" className="chart-y-label">
                {formatCompactAxis(maxBig)}
              </text>
              {midBig > 0n ? (
                <text
                  x={padLeft - 8}
                  y={padTop + plotHeight / 2 + 4}
                  textAnchor="end"
                  className="chart-y-label"
                >
                  {formatCompactAxis(midBig)}
                </text>
              ) : null}
            </>
          ) : null}

          {lane.points.map((_point, index) => {
            const value = values[index];
            const slotX = padLeft + index * slotWidth;
            const centerX = slotX + slotWidth / 2;
            const barX = centerX - barWidth / 2;
            const rawHeight =
              value === null || maxBig === 0n
                ? 0
                : Number((BigInt(value) * BigInt(plotHeight)) / maxBig);
            const barHeight = value !== null && maxBig > 0n && BigInt(value) > 0n ? Math.max(3, rawHeight) : rawHeight;
            const barY = plotBottom - barHeight;
            const isPartial = value !== null && Boolean(coverageOf[index]);
            const showTick = index % labelStride === 0 || index === lane.points.length - 1;
            const tickText = shortTickLabels ? labels[index].slice(5) : labels[index];

            return (
              <g
                key={`${lane.zone}-${labels[index]}`}
                className="chart-slot"
                onMouseEnter={() => setActiveIndex(index)}
                onFocus={() => setActiveIndex(index)}
                onBlur={() => setActiveIndex(null)}
              >
                <rect
                  x={slotX}
                  y={padTop}
                  width={slotWidth}
                  height={plotHeight}
                  rx="4"
                  className="chart-hover-band"
                />
                {value === null ? (
                  <rect
                    x={barX}
                    y={plotBottom - 8}
                    width={barWidth}
                    height={8}
                    rx="3"
                    className="bar bar-unknown"
                  />
                ) : isPartial ? (
                  <g>
                    <path
                      d={roundedTopBarPath(barX, barY, barWidth, barHeight, 5)}
                      className="bar bar-partial"
                    />
                    {barHeight > 4 ? (
                      <path
                        d={roundedTopBarPath(barX, barY, barWidth, barHeight, 5)}
                        fill={`url(#${stripeId})`}
                        pointerEvents="none"
                      />
                    ) : null}
                  </g>
                ) : (
                  <path
                    d={roundedTopBarPath(barX, barY, barWidth, barHeight, 5)}
                    className="bar"
                    style={barHeight > 0 ? { fill: `url(#${gradId})` } : undefined}
                  />
                )}
                {showTick ? (
                  <text x={centerX} y={svgHeight - 6} textAnchor="middle" className="bar-label">
                    {tickText}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <figcaption id={descriptionId} className="visually-hidden">
          {t("statistics.chart.values")}
          {lane.points
            .map((_point, index) => {
              const value = values[index];
              const valueText =
                value === null ? t("common.value.unknown") : formatTokens(value);
              const detail = formatCoverageDetail(coverageOf[index]);
              return detail
                ? `${labels[index]}: ${valueText} (${detail})`
                : `${labels[index]}: ${valueText}`;
            })
            .join("; ")}
        </figcaption>
      </figure>
    </div>
  );
}

function PlanTable({ stats }: { stats: StatisticsDto }) {
  const { t } = useI18n();
  return (
    <div className="table-wrap">
      <table className="plans-table">
        <thead>
          <tr>
            <th scope="col">{t("statistics.plans.scope")}</th>
            <th scope="col">{t("statistics.plans.plan")}</th>
            {PLAN_METRIC_ORDER.map((metricId) => (
              <th scope="col" className="num-col" key={metricId}>
                {t(PLAN_METRIC_LABELS[metricId])}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stats.plans.map((row) => {
            const byId = new Map(row.metrics.map((metric) => [metric.metric_id, metric]));
            return (
              <tr key={`${row.scope_id}-${row.product_id}`}>
                <td>
                  <code className="code-pill">{row.scope_id}</code>
                </td>
                <td>
                  <code className="code-pill">{row.product_id}</code>
                </td>
                {PLAN_METRIC_ORDER.map((metricId) => {
                  const metric = byId.get(metricId);
                  return (
                    <td className="num-col" key={metricId}>
                      {metric ? <MetricValue metric={metric} /> : t("common.value.unknown")}
                      {metric && metric.freshness === "stale" ? (
                        <>
                          {" "}
                          <span className="freshness-badge">{t("common.freshness.stale")}</span>
                        </>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function validRange(range: { start: string; end: string }, today: string): boolean {
  return Boolean(range.start && range.end && range.start <= range.end && range.end <= today);
}

export default function StatisticsScreen() {
  const { t, formatDateTime } = useI18n();
  const [preset, setPreset] = useState<Preset>("last7");
  const [customStart, setCustomStart] = useState<string>(() => addDays(todayUtc(), -6));
  const [customEnd, setCustomEnd] = useState<string>(todayUtc);
  const [grain, setGrain] = useState<Grain>("day");
  const [result, setResult] = useState<{
    stats: StatisticsDto;
    range: { start: string; end: string };
    grain: Grain;
  } | null>(null);
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const readGeneration = useRef(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const generation = ++readGeneration.current;
      const today = todayUtc();
      const range = presetRange(preset, today) ?? {
        start: customStart,
        end: customEnd,
      };
      if (!validRange(range, today)) {
        setPending(false);
        setFailed(false);
        return;
      }
      setPending(true);
      setFailed(false);
      try {
        const next = await ipc.queryStatistics({
          start_date: range.start,
          end_date: range.end,
          reporting_zone: REPORTING_ZONE,
          grain,
        });
        if (!alive || generation !== readGeneration.current) return;
        if (isObsoleteResponse(next.data_revision, revisionTracker.observed())) return;
        revisionTracker.observe(next.data_revision);
        setResult({ stats: next, range, grain });
        setFailed(false);
      } catch {
        // Keep the last successful view; the note explains the failure.
        if (alive && generation === readGeneration.current) setFailed(true);
      } finally {
        if (alive && generation === readGeneration.current) setPending(false);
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
        /* The initial read does not require events. */
      });
    void load();
    return () => {
      alive = false;
      void unsubscribe?.();
    };
  }, [preset, customStart, customEnd, grain]);

  const today = todayUtc();
  const range = presetRange(preset, today) ?? { start: customStart, end: customEnd };
  const invalid = !validRange(range, today);
  const stats = result?.stats;
  const grainLabel = t(result?.grain === "week" ? "statistics.grain.week" : "statistics.grain.day");
  const total = stats?.totals.find((metric) => metric.metric_id === "recorded_tokens");
  const hasUsage =
    total?.value != null || stats?.series.some((point) => pointValue(point) !== null);
  const hasGaps =
    stats?.coverage.some((entry) => entry.status !== "complete") ||
    stats?.series.some((point) => point.coverage.some((entry) => entry.status !== "complete")) ||
    Boolean(stats?.excluded_scopes.length);

  return (
    <section className="panel workspace-page" aria-labelledby="activity-heading">
      <div className="page-heading">
        <div>
          <h2 id="activity-heading">{t("nav.statistics")}</h2>
          <p className="note">{t("activity.intro")}</p>
        </div>
      </div>

      <div className="activity-toolbar">
        <div className="toolbar-controls">
          <div className="filter-field">
            <label htmlFor="statistics-preset">{t("statistics.filter.range")}</label>
            <select
              id="statistics-preset"
              value={preset}
              onChange={(event) => setPreset(event.target.value as Preset)}
            >
              {PRESETS.map((key) => (
                <option key={key} value={key}>
                  {t(PRESET_LABELS[key])}
                </option>
              ))}
            </select>
          </div>
          {preset === "custom" ? (
            <>
              <div className="filter-field">
                <label htmlFor="statistics-custom-start">{t("statistics.filter.customStart")}</label>
                <input
                  id="statistics-custom-start"
                  type="date"
                  value={customStart}
                  max={today}
                  onChange={(event) => setCustomStart(event.target.value)}
                />
              </div>
              <div className="filter-field">
                <label htmlFor="statistics-custom-end">{t("statistics.filter.customEnd")}</label>
                <input
                  id="statistics-custom-end"
                  type="date"
                  value={customEnd}
                  max={today}
                  onChange={(event) => setCustomEnd(event.target.value)}
                />
              </div>
            </>
          ) : null}
          <div className="filter-field">
            <label htmlFor="statistics-grain">{t("statistics.filter.grain")}</label>
            <select
              id="statistics-grain"
              value={grain}
              onChange={(event) => setGrain(event.target.value as Grain)}
            >
              <option value="day">{t("statistics.grain.day")}</option>
              <option value="week">{t("statistics.grain.week")}</option>
            </select>
          </div>
        </div>

        {result && stats ? (
          <div className="toolbar-meta">
            <span className="range-chip">
              {t("statistics.range.summary", {
                start: result.range.start,
                end: result.range.end,
                zone: stats.reporting_zone,
                grain: grainLabel,
              })}
            </span>
            <span className="as-of-text">
              {t("statistics.range.asOf", {
                instant: formatDateTime(new Date(stats.as_of), REPORTING_ZONE),
              })}
            </span>
          </div>
        ) : null}
      </div>

      {invalid ? (
        <p role="status" className="error">
          {t("activity.range.invalid")}
        </p>
      ) : null}
      {failed ? (
        <p role="alert" className="error">
          {t("statistics.error.queryFailed")}
        </p>
      ) : null}
      {pending && !invalid ? (
        <p role="status" className="note">
          {t("activity.loading")}
        </p>
      ) : null}

      {result && stats ? (
        <div className="activity-results">
          {stats.provisional ? (
            <p className="provisional-callout">{t("statistics.range.provisional")}</p>
          ) : null}
          {hasGaps ? (
            <p className="coverage-callout">
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 2.25L14 13H2L8 2.25Z" />
                <path d="M8 6.5v3M8 11.25h.01" />
              </svg>
              <span>{t(hasUsage ? "activity.coverage.partial" : "activity.coverage.missing")}</span>
            </p>
          ) : null}

          {hasUsage && total ? (
            <section className="section-card activity-total">
              <h3 className="section-label">{t("statistics.total.recordedTokens")}</h3>
              <p className="statistics-total">
                <MetricValue metric={total} />
              </p>
            </section>
          ) : !hasUsage ? (
            <div className="empty workspace-empty">
              <h3>{t("activity.empty.title")}</h3>
              <p className="note">{t("activity.empty.body")}</p>
            </div>
          ) : null}

          {[
            ...stats.series.reduce<Map<string, StatisticsPoint[]>>((lanes, point) => {
              const lane = lanes.get(point.zone) ?? [];
              lane.push(point);
              lanes.set(point.zone, lane);
              return lanes;
            }, new Map()),
          ].map(([zone, points], index) => (
            <section key={zone} className="statistics-lane section-card">
              <LaneChart lane={{ zone, points }} laneIndex={index} grainLabel={grainLabel} />
            </section>
          ))}

          {stats.excluded_scopes.length > 0 ? (
            <section className="section-card">
              <h3>{t("statistics.excluded.heading")}</h3>
              <ul className="excluded-list">
                {stats.excluded_scopes.map((excluded) => (
                  <li key={`${excluded.scope_id}-${excluded.metric_id}`}>
                    {t("statistics.excluded.entry", {
                      scope: excluded.scope_id,
                      metric: excluded.metric_id,
                    })}
                    {" — "}
                    <ReasonText reason={excluded.reason} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {stats.plans.length > 0 ? (
            <section className="section-card">
              <h3>{t("statistics.plans.heading")}</h3>
              <PlanTable stats={stats} />
            </section>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

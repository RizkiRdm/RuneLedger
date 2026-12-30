/**
 * Pure Executive Report Generator (local-first, zero heavy PDF bundles).
 * Produces a unified report model rendered to:
 * - Markdown (.md)
 * - Standalone self-contained HTML (.html) with embedded SVG charts
 * - Printable PDF view via browser @media print
 */

import type { SimulationResult } from '../domain/types';
import { buildRunTakeaway } from '../domain/insights';
import { buildDayRecap, type SweepResult } from '../engine/sweeps';
import { formatMoney, formatPercent } from '../utils/format';

export interface ExecutiveReportData {
  title: string;
  generatedAt: string;
  primaryResult: SimulationResult;
  comparisonResults?: SimulationResult[];
  sweepResult?: SweepResult | null;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildMarkdownReport(data: ExecutiveReportData): string {
  const r = data.primaryResult;
  const m = r.metrics;
  const a = r.assumptions;
  const ccy = a.currency;
  const takeaway = buildRunTakeaway(r);
  const recap = buildDayRecap(r);

  const lines: string[] = [
    `# ${data.title}`,
    ``,
    `> Generated locally by Runledger v3.1 on ${new Date(data.generatedAt).toLocaleString()} · Seed \`${a.seed}\` · Engine \`${a.engineVersion}\``,
    ``,
    `## Executive Summary`,
    ``,
    `- **Health Score:** ${recap.healthScore}/100 (${recap.gradeLabel})`,
    `- **Headline:** ${takeaway.headline}`,
    `- **Summary:** ${takeaway.summary}`,
    ``,
    `### Key Highlights`,
    ...takeaway.highlights.map((b) => `- ${b}`),
    ``,
    `## Core Outcomes (${r.scenarioName})`,
    ``,
    `| Metric | Value |`,
    `| --- | ---: |`,
    `| Incoming orders | ${m.incomingOrders} |`,
    `| Completed orders | ${m.fulfilledOrders} |`,
    `| Out of stock / rejected | ${m.rejectedOrders} |`,
    `| Failed payments | ${m.failedPayments} |`,
    ...(m.recoveredPayments ? [`| Recovered via retry | ${m.recoveredPayments} |`] : []),
    ...(m.refundedOrders ? [`| Refunded orders | ${m.refundedOrders} (${formatMoney(m.refundedAmount ?? 0, ccy)}) |`] : []),
    ...(m.unitsRestocked ? [`| Units restocked | ${m.unitsRestocked} (${m.restockOrdersPlaced ?? 0} deliveries) |`] : []),
    `| Remaining inventory | ${m.remainingInventory} units |`,
    `| Gross revenue | ${formatMoney(m.grossRevenue, ccy)} |`,
    `| Total cost | ${formatMoney(m.totalCost, ccy)} |`,
    `| Net profit / margin | ${formatMoney(m.netMargin, ccy)} |`,
    `| Rule breaks | ${m.violationCount} |`,
    ``,
    `## Key Assumptions`,
    ``,
    `- Starting stock: ${a.initialStock} units`,
    `- Incoming demand: ${a.totalOrders} orders over ${a.arrivalWindowHours} hours`,
    `- Processing speed: ${a.capacityPerHour} orders/hr`,
    `- Payment fail rate: ${formatPercent(a.failureProbability)} (Retries: ${a.retryOnFailure ? `On, max ${a.maxPaymentRetries ?? 1}` : 'Off'})`,
    `- Auto-restock: ${a.enableAutoRestock ? `On (+${a.restockQuantity ?? 0} at <= ${a.restockThreshold ?? 0}, ${a.restockLeadTimeHours ?? 1}h lead)` : 'Off'}`,
    `- Refund rate: ${formatPercent(a.refundProbability ?? 0)}`,
    `- Unit price / cost: ${formatMoney(a.unitPrice, ccy)} / ${formatMoney(a.unitCost, ccy)}`,
  ];

  if (data.sweepResult) {
    const s = data.sweepResult;
    lines.push(
      ``,
      `## Optimal Setting Sweep (${s.label})`,
      ``,
      `- **Best ${s.label.toLowerCase()}:** ${s.optimalPoint.value} ${s.unit} → ${formatMoney(s.optimalPoint.netMargin, ccy)} net margin (${s.optimalPoint.fulfilledOrders} completed)`,
      `- **Break-even:** ${s.breakEvenPoint ? `${s.breakEvenPoint.value} ${s.unit}` : 'No break-even point inside tested range'}`,
      ``,
      `| ${s.label} (${s.unit}) | Completed | Missed | Net margin |`,
      `| ---: | ---: | ---: | ---: |`,
      ...s.points.map(
        (p) => `| ${p.value} | ${p.fulfilledOrders} | ${p.rejectedOrders} | ${formatMoney(p.netMargin, ccy)} |`
      )
    );
  }

  if (data.comparisonResults && data.comparisonResults.length >= 2) {
    const headers = data.comparisonResults.map((cr) => cr.scenarioName);
    lines.push(
      ``,
      `## Scenario Comparison`,
      ``,
      `| Metric | ${headers.join(' | ')} |`,
      `| --- | ${headers.map(() => '---:').join(' | ')} |`,
      `| Completed | ${data.comparisonResults.map((cr) => cr.metrics.fulfilledOrders).join(' | ')} |`,
      `| Missed | ${data.comparisonResults.map((cr) => cr.metrics.rejectedOrders).join(' | ')} |`,
      `| Net margin | ${data.comparisonResults.map((cr) => formatMoney(cr.metrics.netMargin, cr.assumptions.currency)).join(' | ')} |`,
      `| Rule breaks | ${data.comparisonResults.map((cr) => cr.metrics.violationCount).join(' | ')} |`
    );
  }

  lines.push(
    ``,
    `---`,
    `*Simulated outcomes reflect configured assumptions and are not guaranteed real-world forecasts.*`
  );

  return lines.join('\n');
}

function buildInlineSweepSvg(sweep: SweepResult, ccy: 'USD' | 'EUR' | 'GBP'): string {
  const w = 640;
  const h = 180;
  const pad = { l: 56, r: 20, t: 18, b: 30 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const ys = sweep.points.map((p) => p.netMargin);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(10, ...ys);
  const rangeY = Math.max(1, maxY - minY);
  const denom = Math.max(1, sweep.points.length - 1);

  const coords = sweep.points.map((p, i) => ({
    x: pad.l + (i / denom) * plotW,
    y: pad.t + plotH - ((p.netMargin - minY) / rangeY) * plotH,
    p,
  }));
  const zeroY = pad.t + plotH - ((0 - minY) / rangeY) * plotH;
  const line = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const peak = coords.find((c) => c.p.value === sweep.optimalPoint.value);

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:640px;height:auto;font-family:monospace">
    <line x1="${pad.l}" x2="${w - pad.r}" y1="${zeroY.toFixed(1)}" y2="${zeroY.toFixed(1)}" stroke="#d4d4d4" stroke-dasharray="4 4" />
    <polyline fill="none" stroke="#0284c7" stroke-width="2.5" points="${line}" />
    ${coords
      .map(
        (c) =>
          `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${c.p.value === sweep.optimalPoint.value ? 5 : 3}" fill="${c.p.value === sweep.optimalPoint.value ? '#059669' : '#0284c7'}" />`
      )
      .join('')}
    ${peak ? `<text x="${peak.x.toFixed(1)}" y="${Math.max(12, peak.y - 9).toFixed(1)}" text-anchor="middle" font-size="11" fill="#047857">Peak: ${peak.p.value} ${escapeHtml(sweep.unit)} (${escapeHtml(formatMoney(peak.p.netMargin, ccy))})</text>` : ''}
    <text x="${pad.l - 6}" y="${pad.t + 6}" text-anchor="end" font-size="10" fill="#737373">${escapeHtml(formatMoney(maxY, ccy))}</text>
    <text x="${pad.l - 6}" y="${pad.t + plotH}" text-anchor="end" font-size="10" fill="#737373">${escapeHtml(formatMoney(minY, ccy))}</text>
    <text x="${pad.l}" y="${h - 8}" font-size="10" fill="#737373">${sweep.points[0]?.value ?? 0} ${escapeHtml(sweep.unit)}</text>
    <text x="${w - pad.r}" y="${h - 8}" text-anchor="end" font-size="10" fill="#737373">${sweep.points[sweep.points.length - 1]?.value ?? 0} ${escapeHtml(sweep.unit)}</text>
  </svg>`;
}

export function buildStandaloneHtmlReport(data: ExecutiveReportData): string {
  const r = data.primaryResult;
  const m = r.metrics;
  const a = r.assumptions;
  const ccy = a.currency;
  const takeaway = buildRunTakeaway(r);
  const recap = buildDayRecap(r);

  const compareHtml =
    data.comparisonResults && data.comparisonResults.length >= 2
      ? `<section>
          <h2>Scenario Comparison</h2>
          <table>
            <thead>
              <tr><th>Metric</th>${data.comparisonResults.map((c) => `<th>${escapeHtml(c.scenarioName)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              <tr><td>Completed orders</td>${data.comparisonResults.map((c) => `<td class="num">${c.metrics.fulfilledOrders}</td>`).join('')}</tr>
              <tr><td>Missed / out of stock</td>${data.comparisonResults.map((c) => `<td class="num">${c.metrics.rejectedOrders}</td>`).join('')}</tr>
              <tr><td>Failed payments</td>${data.comparisonResults.map((c) => `<td class="num">${c.metrics.failedPayments}</td>`).join('')}</tr>
              <tr><td>Net profit / margin</td>${data.comparisonResults.map((c) => `<td class="num"><strong>${escapeHtml(formatMoney(c.metrics.netMargin, c.assumptions.currency))}</strong></td>`).join('')}</tr>
              <tr><td>Rule breaks</td>${data.comparisonResults.map((c) => `<td class="num">${c.metrics.violationCount}</td>`).join('')}</tr>
            </tbody>
          </table>
        </section>`
      : '';

  const sweepHtml = data.sweepResult
    ? `<section>
        <h2>Optimal Setting Sweep (${escapeHtml(data.sweepResult.label)})</h2>
        <p class="muted">Best setting: <strong>${data.sweepResult.optimalPoint.value} ${escapeHtml(data.sweepResult.unit)}</strong> (${escapeHtml(formatMoney(data.sweepResult.optimalPoint.netMargin, ccy))} profit) · Break-even: <strong>${data.sweepResult.breakEvenPoint ? `${data.sweepResult.breakEvenPoint.value} ${escapeHtml(data.sweepResult.unit)}` : 'Not reached in range'}</strong></p>
        <div class="card">${buildInlineSweepSvg(data.sweepResult, ccy)}</div>
      </section>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(data.title)} — Runledger Report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #171717; background: #fff; margin: 0; padding: 32px; line-height: 1.5; }
  .wrap { max-width: 820px; margin: 0 auto; }
  header { border-bottom: 1px solid #e5e5e5; padding-bottom: 18px; margin-bottom: 24px; display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; }
  h1 { margin: 0; font-size: 26px; letter-spacing: -0.02em; }
  h2 { margin: 28px 0 10px; font-size: 16px; }
  .meta { font-size: 12px; color: #737373; font-family: ui-monospace, SFMono-Regular, monospace; }
  .score { border: 1px solid #e5e5e5; border-radius: 12px; padding: 10px 16px; text-align: right; }
  .score strong { font-size: 24px; display: block; line-height: 1.1; }
  .callout { background: #fafafa; border: 1px solid #e5e5e5; border-radius: 12px; padding: 16px 20px; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
  .kpi { border: 1px solid #e5e5e5; border-radius: 10px; padding: 12px; }
  .kpi span { font-size: 11px; color: #737373; display: block; }
  .kpi strong { font-size: 18px; font-family: ui-monospace, SFMono-Regular, monospace; }
  .card { border: 1px solid #e5e5e5; border-radius: 12px; padding: 16px; }
  .muted { font-size: 13px; color: #525252; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border-bottom: 1px solid #e5e5e5; padding: 8px 10px; text-align: left; }
  th { color: #737373; font-weight: 600; background: #fafafa; }
  .num { text-align: right; font-family: ui-monospace, SFMono-Regular, monospace; }
  footer { margin-top: 32px; padding-top: 14px; border-top: 1px solid #e5e5e5; font-size: 11px; color: #737373; }
  @media print { body { padding: 0; } .wrap { max-width: none; } }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <div class="meta">RUNLEDGER EXECUTIVE REPORT · SEED ${escapeHtml(a.seed)} · ENGINE ${escapeHtml(a.engineVersion)}</div>
      <h1>${escapeHtml(data.title)}</h1>
      <div class="muted">${escapeHtml(r.scenarioName)} · ${escapeHtml(new Date(data.generatedAt).toLocaleString())}</div>
    </div>
    <div class="score">
      <span class="meta">HEALTH</span>
      <strong>${recap.healthScore}/100</strong>
      <span class="muted">${escapeHtml(recap.gradeLabel)}</span>
    </div>
  </header>

  <div class="callout">
    <strong>${escapeHtml(takeaway.headline)}</strong>
    <p class="muted" style="margin:6px 0 8px">${escapeHtml(takeaway.summary)}</p>
    <ul style="margin:0;padding-left:18px;font-size:13px">${takeaway.highlights.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
  </div>

  <div class="grid">
    <div class="kpi"><span>Completed</span><strong>${m.fulfilledOrders}/${m.incomingOrders}</strong></div>
    <div class="kpi"><span>Out of stock</span><strong>${m.rejectedOrders}</strong></div>
    <div class="kpi"><span>Net profit</span><strong>${escapeHtml(formatMoney(m.netMargin, ccy))}</strong></div>
    <div class="kpi"><span>Rule breaks</span><strong>${m.violationCount}</strong></div>
  </div>

  ${sweepHtml}
  ${compareHtml}

  <section>
    <h2>Assumptions Snapshot</h2>
    <table>
      <tbody>
        <tr><td>Starting stock</td><td class="num">${a.initialStock} units</td></tr>
        <tr><td>Incoming demand</td><td class="num">${a.totalOrders} orders / ${a.arrivalWindowHours}h</td></tr>
        <tr><td>Processing speed</td><td class="num">${a.capacityPerHour} orders/hr</td></tr>
        <tr><td>Payment failure / retry</td><td class="num">${escapeHtml(formatPercent(a.failureProbability))} · ${a.retryOnFailure ? `Retry x${a.maxPaymentRetries ?? 1}` : 'Off'}</td></tr>
        <tr><td>Auto-restock</td><td class="num">${a.enableAutoRestock ? `+${a.restockQuantity ?? 0} at ≤${a.restockThreshold ?? 0} (${a.restockLeadTimeHours ?? 1}h lead)` : 'Off'}</td></tr>
        <tr><td>Refund rate</td><td class="num">${escapeHtml(formatPercent(a.refundProbability ?? 0))}</td></tr>
        <tr><td>Unit price / cost</td><td class="num">${escapeHtml(formatMoney(a.unitPrice, ccy))} / ${escapeHtml(formatMoney(a.unitCost, ccy))}</td></tr>
      </tbody>
    </table>
  </section>

  <footer>Simulated outcomes are deterministic estimates based on configured assumptions and are not guaranteed real-world forecasts.</footer>
</div>
</body>
</html>`;
}

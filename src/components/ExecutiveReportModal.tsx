/**
 * Local-first Executive Report Modal:
 * - Print / Save as PDF (uses crisp @media print CSS, zero heavy PDF libs)
 * - Download standalone HTML (.html) with embedded SVG sweep chart
 * - Download Markdown (.md)
 */

import { Download, FileText, Printer, X } from 'lucide-react';
import { buildRunTakeaway } from '../domain/insights';
import { buildDayRecap } from '../engine/sweeps';
import {
  buildMarkdownReport,
  buildStandaloneHtmlReport,
  type ExecutiveReportData,
} from '../reports/reportGenerator';
import { downloadTextFile, formatMoney } from '../utils/format';

interface ExecutiveReportModalProps {
  data: ExecutiveReportData;
  onClose: () => void;
}

export function ExecutiveReportModal({ data, onClose }: ExecutiveReportModalProps) {
  const r = data.primaryResult;
  const m = r.metrics;
  const ccy = r.assumptions.currency;
  const takeaway = buildRunTakeaway(r);
  const recap = buildDayRecap(r);

  const safeSlug = data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'runledger-report';

  const handleDownloadHtml = () => {
    const html = buildStandaloneHtmlReport(data);
    downloadTextFile(`${safeSlug}.html`, html, 'text/html;charset=utf-8');
  };

  const handleDownloadMarkdown = () => {
    const md = buildMarkdownReport(data);
    downloadTextFile(`${safeSlug}.md`, md, 'text/markdown;charset=utf-8');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Executive Report Preview"
    >
      <div className="flex max-h-[90vh] w-full max-w-[820px] flex-col overflow-hidden rounded-[20px] bg-white shadow-2xl ring-1 ring-black/10 print:max-h-none print:max-w-none print:rounded-none print:shadow-none print:ring-0">
        {/* Top bar hidden when printing */}
        <div className="flex flex-col gap-3 border-b border-[#e5e5e5] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[15px] font-semibold text-black">Export Executive Report</div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report preview"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#737373] hover:bg-[#f5f5f5] hover:text-black sm:hidden"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-3 text-[12px] font-medium text-black hover:bg-[#f5f5f5] sm:min-h-0 sm:h-8"
            >
              <FileText className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Markdown
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-3 text-[12px] font-medium text-black hover:bg-[#f5f5f5] sm:min-h-0 sm:h-8"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              HTML
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-black px-3.5 text-[12px] font-medium text-white hover:opacity-90 sm:min-h-0 sm:h-8"
            >
              <Printer className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report preview"
              className="hidden h-8 w-8 items-center justify-center rounded-full text-[#737373] hover:bg-[#f5f5f5] hover:text-black sm:inline-flex"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Document Preview */}
        <div className="print-report-area overflow-y-auto p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[#e5e5e5] pb-5 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#737373]">
                Runledger Executive Report · Seed {r.assumptions.seed}
              </div>
              <h1 className="mt-1 text-[24px] font-semibold tracking-tight text-black">
                {data.title}
              </h1>
              <div className="text-[13px] text-[#525252]">
                {r.scenarioName} · {new Date(data.generatedAt).toLocaleString()}
              </div>
            </div>
            <div className="rounded-[12px] border border-[#e5e5e5] px-4 py-2.5 text-left sm:text-right">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#737373]">
                Health Score
              </div>
              <div className="font-mono text-[24px] font-semibold leading-none text-black tabular-nums">
                {recap.healthScore}/100
              </div>
              <div className="mt-0.5 text-[12px] font-medium text-[#525252]">{recap.gradeLabel}</div>
            </div>
          </div>

          <div className="mt-5 rounded-[14px] border border-[#e5e5e5] bg-[#fafafa] p-4">
            <div className="text-[15px] font-semibold text-black">{takeaway.headline}</div>
            <p className="mt-1 text-[13px] text-[#525252]">{takeaway.summary}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-[#171717]">
              {takeaway.highlights.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[12px] border border-[#e5e5e5] p-3">
              <div className="text-[11px] text-[#737373]">Completed</div>
              <div className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-black">
                {m.fulfilledOrders}/{m.incomingOrders}
              </div>
            </div>
            <div className="rounded-[12px] border border-[#e5e5e5] p-3">
              <div className="text-[11px] text-[#737373]">Out of stock</div>
              <div className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-black">
                {m.rejectedOrders}
              </div>
            </div>
            <div className="rounded-[12px] border border-[#e5e5e5] p-3">
              <div className="text-[11px] text-[#737373]">Net profit</div>
              <div className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-black">
                {formatMoney(m.netMargin, ccy)}
              </div>
            </div>
            <div className="rounded-[12px] border border-[#e5e5e5] p-3">
              <div className="text-[11px] text-[#737373]">Rule breaks</div>
              <div className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-black">
                {m.violationCount}
              </div>
            </div>
          </div>

          {data.comparisonResults && data.comparisonResults.length >= 2 && (
            <div className="mt-6">
              <h2 className="text-[14px] font-semibold text-black">Scenario Comparison</h2>
              <div className="mt-2 overflow-x-auto rounded-[12px] border border-[#e5e5e5]">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[#e5e5e5] bg-[#fafafa] text-[#737373]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Metric</th>
                      {data.comparisonResults.map((cr) => (
                        <th key={cr.scenarioId} className="px-3 py-2 text-right font-medium">
                          {cr.scenarioName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e5e5]">
                    <tr>
                      <td className="px-3 py-2">Completed orders</td>
                      {data.comparisonResults.map((cr) => (
                        <td key={cr.scenarioId} className="px-3 py-2 text-right font-mono tabular-nums">
                          {cr.metrics.fulfilledOrders}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2">Missed / out of stock</td>
                      {data.comparisonResults.map((cr) => (
                        <td key={cr.scenarioId} className="px-3 py-2 text-right font-mono tabular-nums">
                          {cr.metrics.rejectedOrders}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-medium text-black">Net profit</td>
                      {data.comparisonResults.map((cr) => (
                        <td key={cr.scenarioId} className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-black">
                          {formatMoney(cr.metrics.netMargin, cr.assumptions.currency)}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <p className="mt-6 border-t border-[#e5e5e5] pt-3 text-[11px] text-[#737373]">
            Simulated outcomes are deterministic estimates based on configured assumptions and are not guaranteed real-world forecasts.
          </p>
        </div>
      </div>
    </div>
  );
}

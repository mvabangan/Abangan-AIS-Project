import { useState } from 'react';
import type {
  BudgetCadence,
  BudgetEntry,
  CategoryDefinition,
  CurrencyCode,
  LedgerSummary,
} from '../types/advisor.ts';
import {
  DEFAULT_CATEGORIES,
  buildMoneyBreakdownSlices,
  formatCurrency,
} from '../utils/finance.ts';

export type BreakdownChartMode = 'circle' | 'segmented' | 'bar';

interface MoneyBreakdownChartsProps {
  summary: LedgerSummary;
  cadence: BudgetCadence;
  periodLabel: string;
  currency: CurrencyCode;
  entries?: BudgetEntry[];
  categories?: CategoryDefinition[];
}

export function MoneyBreakdownCharts({
  summary,
  cadence,
  periodLabel,
  currency,
  entries = [],
  categories = DEFAULT_CATEGORIES,
}: MoneyBreakdownChartsProps) {
  const [chartMode, setChartMode] = useState<BreakdownChartMode>('circle');

  const slices = buildMoneyBreakdownSlices(entries, categories, summary, 5);
  const totalOutflows =
    summary.inventoryCosts +
    summary.operatingExpenses +
    summary.householdDraw +
    summary.existingLoanPayments +
    summary.savingsDepositsFromLedger;
  const totalMoneyIn = summary.totalIncome + summary.savingsWithdrawalsFromLedger;

  const maxCategoryAmount = Math.max(...slices.map((s) => s.amount), 1);

  // Donut circle math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const sliceTotal = slices.reduce((sum, s) => sum + Math.max(0, s.amount), 0);

  const donutSegments = (() => {
    let accumulatedFraction = 0;
    return slices.map((slice) => {
      const fraction = sliceTotal > 0 ? Math.max(0, slice.amount) / sliceTotal : 0;
      const dashLength = fraction * circumference;
      const dashOffset = -accumulatedFraction * circumference;
      accumulatedFraction += fraction;
      return {
        ...slice,
        fraction,
        dashLength,
        dashOffset,
      };
    });
  })();

  return (
    <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Where Your Money Goes
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {cadence === 'all_time'
              ? 'All-Time'
              : cadence === 'daily'
                ? 'Daily'
                : 'Weekly'}
            : {periodLabel} · Safety savings goal (
            {cadence === 'daily' ? '14 days' : '4 wks'}):{' '}
            {formatCurrency(summary.recommendedEmergencyBufferTarget, currency)}
          </p>
        </div>

        <div className="self-start sm:self-auto">
          <label htmlFor="chart-view-select" className="sr-only">
            Chart view
          </label>
          <select
            id="chart-view-select"
            aria-label="Chart view"
            value={chartMode}
            onChange={(e) => setChartMode(e.target.value as BreakdownChartMode)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-200 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
          >
            <option value="circle">Circle Graph</option>
            <option value="segmented">Segmented Bar</option>
            <option value="bar">Bar Graph</option>
          </select>
        </div>
      </div>

      {totalMoneyIn === 0 && totalOutflows === 0 && slices.length === 0 ? (
        <div
          className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-400"
          data-testid="chart-empty"
        >
          No money coming in or going out recorded for {periodLabel}.
        </div>
      ) : (
        <>
          {/* Mode 1: Circle (Donut) Graph — Default */}
          {chartMode === 'circle' && (
            <div
              className="mt-4 flex flex-col items-center gap-6 sm:flex-row sm:items-center"
              data-testid="chart-circle"
            >
              <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
                <svg
                  viewBox="0 0 144 144"
                  className="h-40 w-40 -rotate-90"
                  role="img"
                  aria-label="Circle graph showing where your store money goes"
                >
                  <circle
                    cx="72"
                    cy="72"
                    r={radius}
                    fill="none"
                    className="stroke-slate-100 dark:stroke-[#1b2b27]"
                    strokeWidth="18"
                  />
                  {sliceTotal > 0 &&
                    donutSegments.map(
                      (seg) =>
                        seg.dashLength > 0 && (
                          <circle
                            key={seg.id}
                            cx="72"
                            cy="72"
                            r={radius}
                            fill="none"
                            stroke={seg.strokeHex}
                            strokeWidth="18"
                            strokeDasharray={`${seg.dashLength} ${circumference}`}
                            strokeDashoffset={seg.dashOffset}
                          />
                        ),
                    )}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {summary.savingsWithdrawalsFromLedger > 0 ? 'Money In' : 'Total Sales'}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatCurrency(totalMoneyIn, currency)}
                  </span>
                </div>
              </div>

              <div className="w-full flex-1 space-y-2">
                {slices.map((slice) => (
                  <div
                    key={slice.id}
                    className="flex items-center justify-between border-b border-slate-100 pb-1.5 last:border-b-0 last:pb-0 text-xs dark:border-[#1c2b27]"
                  >
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-xs shrink-0 ${slice.barColorClass}`}
                      />
                      <span className="truncate">{slice.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(slice.amount, currency)}{' '}
                      <span className="text-slate-400 dark:text-slate-500">({slice.percent}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mode 2: Segmented Bar */}
          {chartMode === 'segmented' && (
            <div className="mt-4" data-testid="chart-segmented">
              <div
                className="flex h-3.5 w-full overflow-hidden rounded bg-slate-100 dark:bg-[#1b2b27]"
                role="img"
                aria-label="Segmented bar showing where your store money goes"
              >
                {slices.map(
                  (slice) =>
                    slice.percent > 0 && (
                      <div
                        key={slice.id}
                        style={{ width: `${slice.percent}%` }}
                        className={slice.barColorClass}
                        title={`${slice.label}: ${slice.percent}%`}
                      />
                    ),
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {slices.map((slice) => (
                  <span key={slice.id} className="flex items-center gap-1.5">
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-xs ${slice.barColorClass}`}
                    />
                    <span>
                      {slice.label} ({slice.percent}%)
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Mode 3: Bar Graph */}
          {chartMode === 'bar' && (
            <div className="mt-4 space-y-3" data-testid="chart-bar">
              {slices.map((slice) => {
                const barWidth =
                  slice.amount > 0
                    ? Math.max(3, Math.round((slice.amount / maxCategoryAmount) * 100))
                    : 0;
                return (
                  <div
                    key={slice.id}
                    className="grid grid-cols-1 gap-1 sm:grid-cols-12 sm:items-center sm:gap-3"
                  >
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 sm:col-span-4 truncate">
                      {slice.label}
                    </span>
                    <div className="sm:col-span-5">
                      <div className="h-3 w-full overflow-hidden rounded bg-slate-100 dark:bg-[#1b2b27]">
                        {barWidth > 0 && (
                          <div
                            style={{ width: `${barWidth}%` }}
                            className={`h-full rounded ${slice.barColorClass} transition-all`}
                          />
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 sm:col-span-3 sm:justify-end sm:gap-2">
                      <span>{formatCurrency(slice.amount, currency)}</span>
                      <span className="text-slate-400 dark:text-slate-500">({slice.percent}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {summary.missingDataNotes.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-[#1c2b27]">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-400">
            Helpful Things to Check
          </p>
          <ul className="mt-1 list-disc pl-4 text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
            {summary.missingDataNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

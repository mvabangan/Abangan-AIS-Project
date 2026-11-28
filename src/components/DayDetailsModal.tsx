import { CalendarDays, X } from 'lucide-react';
import type {
  BudgetEntry,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  SavingsGoal,
} from '../types/advisor.ts';
import {
  formatCalendarDate,
  formatCurrency,
  getCategoryMeta,
  getDayBreakdown,
} from '../utils/finance.ts';

interface DayDetailsModalProps {
  isOpen: boolean;
  dateIso: string;
  currency: CurrencyCode;
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
  loans?: LoanObligation[];
  savingsGoals?: SavingsGoal[];
  dailyNotes: Record<string, string>;
  onClose: () => void;
}

export function DayDetailsModal({
  isOpen,
  dateIso,
  currency,
  entries,
  categories,
  loans = [],
  savingsGoals = [],
  dailyNotes,
  onClose,
}: DayDetailsModalProps) {
  if (!isOpen) return null;

  const breakdown = getDayBreakdown(dateIso, entries, categories, dailyNotes);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-details-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1f302b] dark:bg-[#111a18]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f302b]">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
            <div>
              <h2
                id="day-details-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
              >
                Day Details · {formatCalendarDate(dateIso)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {breakdown.entries.length}{' '}
                {breakdown.entries.length === 1 ? 'transaction' : 'transactions'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close day details"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#16221f] dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 sm:grid-cols-3 sm:divide-y-0 sm:divide-x dark:divide-[#1f302b] dark:border-[#1f302b] dark:bg-[#0d1412]">
            <div className="p-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Money In (Income)</p>
              <p className="mt-1 font-mono text-base font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                +{formatCurrency(breakdown.incomeTotal, currency)}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Money Out (Expense)</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                -{formatCurrency(breakdown.expenseTotal, currency)}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Day Net</p>
              <p
                className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                  breakdown.netTotal < 0
                    ? 'text-red-700 dark:text-red-400'
                    : breakdown.netTotal > 0
                      ? 'text-teal-700 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatCurrency(breakdown.netTotal, currency)}
              </p>
            </div>
          </div>

          {/* Daily Note */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-[#1f302b] dark:bg-[#0d1412]">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Daily Note</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {breakdown.note || 'No note saved for this day.'}
            </p>
          </div>

          {/* Category Totals */}
          {breakdown.categoryTotals.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                Breakdown by Category
              </h3>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-[#1a2824] dark:border-[#1f302b]">
                {breakdown.categoryTotals.map((cat) => (
                  <div
                    key={cat.categoryId}
                    className="flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {cat.label}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        cat.flow === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {cat.flow === 'income' ? '+' : '-'}
                      {formatCurrency(cat.total, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Transactions List */}
          <div>
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
              Transactions on {formatCalendarDate(dateIso)}
            </h3>
            {breakdown.entries.length === 0 ? (
              <div className="rounded-lg border border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-[#1f302b] dark:text-slate-400">
                No transactions recorded on this date.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-[#1a2824] dark:border-[#1f302b]">
                {breakdown.entries.map((entry) => {
                  const meta = getCategoryMeta(entry.category, categories);
                  const linkedLoan = entry.loanId
                    ? loans.find((l) => l.id === entry.loanId)
                    : undefined;
                  const linkedGoal = entry.savingsGoalId
                    ? savingsGoals.find((g) => g.id === entry.savingsGoalId)
                    : undefined;
                  const linkedLabel = linkedLoan?.lenderName ?? linkedGoal?.name;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {entry.description}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {meta.label}
                          {linkedLabel ? ` · ${linkedLabel}` : ''}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
                          meta.flow === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {meta.flow === 'income' ? '+' : '-'}
                        {formatCurrency(entry.amount, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-[#1f302b]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

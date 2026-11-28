import { AlertTriangle, CalendarRange, CheckCircle2, Clock, X } from 'lucide-react';
import type { BudgetEntry, CurrencyCode, LoanObligation } from '../types/advisor.ts';
import {
  buildLoanSchedule,
  formatCalendarDate,
  formatCurrency,
} from '../utils/finance.ts';

interface LoanScheduleModalProps {
  loan: LoanObligation | null;
  entries: BudgetEntry[];
  currency: CurrencyCode;
  onClose: () => void;
  onPayLoan?: (loan: LoanObligation) => void;
}

export function LoanScheduleModal({
  loan,
  entries,
  currency,
  onClose,
  onPayLoan,
}: LoanScheduleModalProps) {
  if (!loan) return null;

  const schedule = buildLoanSchedule(loan, entries);
  const periodLabel =
    loan.cadence === 'monthly'
      ? 'Month'
      : loan.cadence === 'weekly'
        ? 'Week'
        : 'Day';
  const cadenceLabel =
    loan.cadence === 'monthly'
      ? 'Monthly'
      : loan.cadence === 'weekly'
        ? 'Weekly'
        : 'Daily';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loan-schedule-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1f302b] dark:bg-[#111a18]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f302b]">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarRange className="h-4 w-4 shrink-0 text-teal-700 dark:text-emerald-400" />
            <div className="min-w-0">
              <h2
                id="loan-schedule-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-50 truncate"
              >
                Payment Schedule · {loan.lenderName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {cadenceLabel}
                {loan.termMonths ? ` · ${loan.termMonths} ${loan.termMonths === 1 ? 'month' : 'months'}` : ''}
                {' · '}
                {schedule.installments.length}{' '}
                {schedule.installments.length === 1 ? 'installment' : 'installments'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close loan payment schedule"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#16221f] dark:hover:text-slate-200 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 sm:grid-cols-3 sm:divide-y-0 sm:divide-x dark:divide-[#1f302b] dark:border-[#1f302b] dark:bg-[#0d1412]">
            <div className="p-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Loan / Remaining</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrency(schedule.totalLoan, currency)}
              </p>
              <p
                className={`mt-0.5 font-mono text-xs tabular-nums ${
                  schedule.remainingBalance === 0
                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {schedule.remainingBalance === 0
                  ? 'Paid Off'
                  : `${formatCurrency(schedule.remainingBalance, currency)} left`}
              </p>
            </div>

            <div className="p-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Paid So Far</p>
              <p className="mt-1 font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatCurrency(schedule.totalPaid, currency)}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {schedule.paidInstallmentsCount} of {schedule.installments.length} paid
              </p>
            </div>

            <div className="p-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Scheduled Payments</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrency(schedule.totalScheduled, currency)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {schedule.nextUnpaidDueDate
                  ? `Next due ${formatCalendarDate(schedule.nextUnpaidDueDate)}`
                  : 'All installments settled'}
              </p>
            </div>
          </div>

          {/* Installments Table */}
          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-[#1f302b]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-400">
                    <th className="px-4 py-2.5">Period</th>
                    <th className="px-4 py-2.5">Due Date</th>
                    <th className="px-4 py-2.5 text-right">Scheduled</th>
                    <th className="px-4 py-2.5 text-right">Paid</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1a2824]">
                  {schedule.installments.map((inst) => (
                    <tr key={inst.periodNumber} className="hover:bg-slate-50/70 dark:hover:bg-[#15211e]">
                      <td className="px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap font-mono tabular-nums">
                        {periodLabel} {inst.periodNumber}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap font-mono tabular-nums">
                        {formatCalendarDate(inst.dueDate)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatCurrency(inst.scheduledAmount, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span
                          className={
                            inst.amountPaid > 0
                              ? 'font-medium text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }
                        >
                          {formatCurrency(inst.amountPaid, currency)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {inst.status === 'paid' && (
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Paid</span>
                          </span>
                        )}
                        {inst.status === 'overdue' && (
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300">
                              <AlertTriangle className="h-3 w-3" />
                              <span>Overdue</span>
                            </span>
                            <span className="font-mono text-[11px] text-red-700 dark:text-red-400 tabular-nums">
                              {formatCurrency(inst.shortfall, currency)} short
                            </span>
                          </div>
                        )}
                        {inst.status === 'upcoming' && (
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300">
                              <Clock className="h-3 w-3" />
                              <span>Upcoming</span>
                            </span>
                            {inst.amountPaid > 0 && inst.shortfall > 0 && (
                              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatCurrency(inst.shortfall, currency)} left
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-[#1f302b]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Payments apply in order and advance your next due date automatically.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {schedule.remainingBalance > 0 && onPayLoan && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPayLoan(loan);
                }}
                className="rounded-lg border border-teal-700 bg-white px-3.5 py-2 text-xs font-medium text-teal-800 hover:bg-teal-50 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap"
              >
                Pay Loan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

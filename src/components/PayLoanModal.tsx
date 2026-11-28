import { useEffect, useState, type FormEvent } from 'react';
import { Banknote, X } from 'lucide-react';
import type { BudgetEntry, CurrencyCode, LoanObligation } from '../types/advisor.ts';
import {
  buildLoanSchedule,
  formatCalendarDate,
  formatCurrency,
  getTodayIsoDate,
  round2,
} from '../utils/finance.ts';

interface PayLoanModalProps {
  loan: LoanObligation | null;
  entries?: BudgetEntry[];
  currency: CurrencyCode;
  onClose: () => void;
  onConfirmPayment: (payload: {
    loanId: string;
    dateLabel: string;
    amount: number;
    description: string;
  }) => void;
}

export function PayLoanModal({
  loan,
  entries = [],
  currency,
  onClose,
  onConfirmPayment,
}: PayLoanModalProps) {
  const [dateLabel, setDateLabel] = useState(() => getTodayIsoDate());
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const schedule = loan ? buildLoanSchedule(loan, entries) : null;
  const nextUnpaid = schedule?.installments.find((i) => i.status !== 'paid');

  useEffect(() => {
    if (loan) {
      const currentSchedule = buildLoanSchedule(loan, entries);
      const nextDue = currentSchedule.installments.find((i) => i.status !== 'paid');
      const suggested =
        nextDue && nextDue.shortfall > 0
          ? Math.min(nextDue.shortfall, loan.remainingBalance)
          : loan.paymentPerPeriod > 0
            ? Math.min(loan.paymentPerPeriod, loan.remainingBalance)
            : loan.remainingBalance;
      setDateLabel(getTodayIsoDate());
      setAmountInput(suggested > 0 ? String(suggested) : '');
      setDescription(`Payment to ${loan.lenderName}`);
      setError(null);
    }
  }, [loan, entries]);

  if (!loan) return null;

  const parsedAmount = Number(amountInput);
  const validPreviewAmount =
    Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
  const projectedBalance = Math.max(
    0,
    round2(loan.remainingBalance - validPreviewAmount),
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a payment amount greater than zero.');
      return;
    }

    onConfirmPayment({
      loanId: loan.id,
      dateLabel: dateLabel.trim() || getTodayIsoDate(),
      amount: parsedAmount,
      description: description.trim() || `Payment to ${loan.lenderName}`,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-loan-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#1f302b] dark:bg-[#111a18]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 dark:border-[#1f302b]">
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
            <div>
              <h2
                id="pay-loan-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
              >
                Pay Loan · {loan.lenderName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Still owed: {formatCurrency(loan.remainingBalance, currency)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pay loan modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#16221f] dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pay-loan-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Payment Date
              </label>
              <input
                id="pay-loan-date"
                type="date"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="pay-loan-amount"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Amount ({currency})
              </label>
              <input
                id="pay-loan-amount"
                type="number"
                min="0"
                step="0.01"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="0.00"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="pay-loan-description"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Description
            </label>
            <input
              id="pay-loan-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={`Payment to ${loan.lenderName}`}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
            />
          </div>

          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-300">
            <div className="flex items-center justify-between">
              <span>Remaining balance after payment</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  projectedBalance === 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {projectedBalance === 0
                  ? `${formatCurrency(0, currency)} (Paid Off)`
                  : formatCurrency(projectedBalance, currency)}
              </span>
            </div>
            {nextUnpaid && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Next due: {formatCalendarDate(nextUnpaid.dueDate)} ({formatCurrency(nextUnpaid.shortfall, currency)}). Paying extra automatically covers future installments in advance.
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-[#1f302b]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
            >
              Record Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

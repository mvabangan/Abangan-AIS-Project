import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Banknote, CalendarRange, CheckCircle2, History, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type {
  BudgetCadence,
  BudgetEntry,
  CurrencyCode,
  LedgerSummary,
  LoanCadence,
  LoanObligation,
  ProposedLoan,
} from '../types/advisor.ts';
import {
  DEFAULT_PAGE_SIZE,
  buildLoanSchedule,
  formatCalendarDate,
  formatCurrency,
  getDaysUntilDue,
  getLoanInstallmentCount,
  getLoanPaymentHistory,
  getTodayIsoDate,
  hasProposedLoanInput,
  offsetIsoDate,
  paginateItems,
  round2,
} from '../utils/finance.ts';
import { LoanScheduleModal } from './LoanScheduleModal.tsx';
import { PaginationControls } from './PaginationControls.tsx';
import { PayLoanModal } from './PayLoanModal.tsx';

interface LoansViewProps {
  currency: CurrencyCode;
  cadence: BudgetCadence;
  entries?: BudgetEntry[];
  loans: LoanObligation[];
  onAddLoan: (loan: Omit<LoanObligation, 'id'>) => void;
  onDeleteLoan: (id: string) => void;
  onPayLoan: (payload: {
    loanId: string;
    dateLabel: string;
    amount: number;
    description: string;
  }) => void;
  proposedLoan: ProposedLoan;
  onChangeProposedLoan: (next: ProposedLoan) => void;
  summary: LedgerSummary;
}

export function LoansView({
  currency,
  cadence,
  entries = [],
  loans,
  onAddLoan,
  onDeleteLoan,
  onPayLoan,
  proposedLoan,
  onChangeProposedLoan,
  summary,
}: LoansViewProps) {
  const [lenderName, setLenderName] = useState('');
  const [remainingBalance, setRemainingBalance] = useState('');
  const [paymentPerPeriod, setPaymentPerPeriod] = useState('');
  const [loanCadence, setLoanCadence] = useState<LoanCadence>(
    cadence === 'daily' ? 'daily' : 'weekly',
  );
  const [termMonths, setTermMonths] = useState('6');
  const [nextDueDate, setNextDueDate] = useState(() => offsetIsoDate(7));
  const [interestNote, setInterestNote] = useState('');
  const [loanError, setLoanError] = useState<string | null>(null);
  const [payingLoan, setPayingLoan] = useState<LoanObligation | null>(null);
  const [scheduleLoan, setScheduleLoan] = useState<LoanObligation | null>(null);
  const [loansPage, setLoansPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);

  const paginatedLoans = useMemo(
    () => paginateItems(loans, loansPage, DEFAULT_PAGE_SIZE),
    [loans, loansPage],
  );

  useEffect(() => {
    if (loansPage !== paginatedLoans.currentPage) {
      setLoansPage(paginatedLoans.currentPage);
    }
  }, [loansPage, paginatedLoans.currentPage]);

  const paymentHistory = useMemo(
    () => getLoanPaymentHistory(entries, loans),
    [entries, loans],
  );

  const paginatedHistory = useMemo(
    () => paginateItems(paymentHistory, historyPage, DEFAULT_PAGE_SIZE),
    [paymentHistory, historyPage],
  );

  useEffect(() => {
    if (historyPage !== paginatedHistory.currentPage) {
      setHistoryPage(paginatedHistory.currentPage);
    }
  }, [historyPage, paginatedHistory.currentPage]);

  const previewPayment = Number(paymentPerPeriod);
  const previewTerm = Number(termMonths);
  const hasValidPreview =
    Number.isFinite(previewPayment) &&
    previewPayment > 0 &&
    Number.isFinite(previewTerm) &&
    previewTerm >= 1;
  const previewInstallments = hasValidPreview
    ? getLoanInstallmentCount(loanCadence, Math.round(previewTerm), undefined, previewPayment)
    : 0;
  const previewTotalScheduled = hasValidPreview
    ? round2(previewInstallments * previewPayment)
    : 0;

  const handleAddLoan = (e: FormEvent) => {
    e.preventDefault();
    const trimmedLender = lenderName.trim();
    const hasTypedBalance = remainingBalance.trim().length > 0;
    const balance = Number(remainingBalance);
    const payment = Number(paymentPerPeriod);
    const parsedTerm = Math.round(Number(termMonths));

    if (!trimmedLender) {
      setLoanError('Please enter who the loan is from.');
      return;
    }
    if (!Number.isFinite(payment) || payment <= 0) {
      setLoanError('Please enter a payment amount greater than zero.');
      return;
    }
    if (!Number.isFinite(parsedTerm) || parsedTerm < 1) {
      setLoanError('Please enter a loan term of at least 1 month.');
      return;
    }

    const installmentCount = getLoanInstallmentCount(
      loanCadence,
      parsedTerm,
      undefined,
      payment,
    );
    const computedScheduled = round2(payment * installmentCount);
    const finalBalance = hasTypedBalance
      ? Number.isFinite(balance) && balance >= 0
        ? round2(balance)
        : 0
      : computedScheduled;
    const anchorDue = nextDueDate.trim() || getTodayIsoDate();

    onAddLoan({
      lenderName: trimmedLender,
      initialBalance: finalBalance,
      remainingBalance: finalBalance,
      paymentPerPeriod: payment,
      cadence: loanCadence,
      termMonths: parsedTerm,
      startDueDate: anchorDue,
      nextDueDate: anchorDue,
      interestNote: interestNote.trim() || `${parsedTerm} mo term`,
    });

    setLenderName('');
    setRemainingBalance('');
    setPaymentPerPeriod('');
    setTermMonths('6');
    setNextDueDate(offsetIsoDate(7));
    setInterestNote('');
    setLoanError(null);
  };

  const statusMeta = {
    healthy: {
      label: 'Safe Loan Level',
      color: 'text-emerald-700 dark:text-emerald-400',
      detail: 'Your loan payments stay comfortably below 15% of your total sales.',
    },
    caution: {
      label: 'Getting Tight',
      color: 'text-amber-700 dark:text-amber-400',
      detail: 'Loan payments take 15%–25% of your sales or leave no extra money left over.',
    },
    strained: {
      label: 'Too Much Debt',
      color: 'text-red-700 dark:text-red-400',
      detail: 'Loan payments would take over 25% of sales or leave your store short on cash.',
    },
    insufficient_data: {
      label: 'Add Sales First',
      color: 'text-slate-600 dark:text-slate-400',
      detail: 'Record your store sales on the Record Transaction page to see your Loan % of Sales.',
    },
  }[summary.safeBorrowingStatus];

  const inputClassName =
    'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20';

  return (
    <div className="space-y-6">
      {/* Add Existing Loan Form */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
          Add a Current Loan
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          List any loans you are paying back right now—such as community loans, supplier credit, or family loans.
        </p>

        <form
          onSubmit={handleAddLoan}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12"
        >
          <div className="sm:col-span-4">
            <label
              htmlFor="loan-lender"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Who You Borrowed From
            </label>
            <input
              id="loan-lender"
              type="text"
              value={lenderName}
              onChange={(e) => setLenderName(e.target.value)}
              placeholder="e.g., Community Group"
              className={inputClassName}
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="loan-balance"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Still Owed ({currency})
            </label>
            <input
              id="loan-balance"
              type="number"
              min="0"
              step="0.01"
              value={remainingBalance}
              onChange={(e) => setRemainingBalance(e.target.value)}
              placeholder="0.00"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="loan-payment"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Payment ({currency})
            </label>
            <input
              id="loan-payment"
              type="number"
              min="0"
              step="0.01"
              value={paymentPerPeriod}
              onChange={(e) => setPaymentPerPeriod(e.target.value)}
              placeholder="0.00"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="loan-cadence"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              How Often
            </label>
            <select
              id="loan-cadence"
              value={loanCadence}
              onChange={(e) => setLoanCadence(e.target.value as LoanCadence)}
              className={inputClassName}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="loan-term-months"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Loan Term (months)
            </label>
            <input
              id="loan-term-months"
              type="number"
              min="1"
              step="1"
              value={termMonths}
              onChange={(e) => setTermMonths(e.target.value)}
              placeholder="e.g., 6"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="loan-due-date"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Next Due Date
            </label>
            <input
              id="loan-due-date"
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="loan-notes"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Short Note
            </label>
            <input
              id="loan-notes"
              type="text"
              value={interestNote}
              onChange={(e) => setInterestNote(e.target.value)}
              placeholder="e.g., 6 mos total"
              className={inputClassName}
            />
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Add Loan</span>
            </button>
          </div>
        </form>

        {hasValidPreview && (
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Expected schedule: {previewInstallments} {loanCadence}{' '}
            {previewInstallments === 1 ? 'payment' : 'payments'} of{' '}
            {formatCurrency(previewPayment, currency)} · Total scheduled{' '}
            {formatCurrency(previewTotalScheduled, currency)}
          </p>
        )}

        {loanError && (
          <p role="alert" className="mt-2.5 text-xs font-medium text-red-700 dark:text-red-400">
            {loanError}
          </p>
        )}
      </section>

      {/* Existing Loans Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#1f302b]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Current Loans
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {loans.length} {loans.length === 1 ? 'loan' : 'loans'}
          </span>
        </div>

        {loans.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No current loans listed
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add a loan above if you are paying one off, or test a new loan idea below.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Loan Cards */}
            <div className="divide-y divide-slate-100 dark:divide-[#1a2824] md:hidden">
              {paginatedLoans.items.map((loan) => {
                const schedule = buildLoanSchedule(loan, entries);
                const isPaidOff = (Number(loan.remainingBalance) || 0) <= 0;
                const daysUntil = isPaidOff ? null : getDaysUntilDue(loan.nextDueDate);
                let dueNote: string | null = null;
                let dueTone = 'text-slate-500 dark:text-slate-400';
                if (daysUntil !== null && daysUntil <= 3) {
                  if (daysUntil < 0) {
                    const overdue = Math.abs(daysUntil);
                    dueNote =
                      overdue === 1
                        ? 'Overdue by 1 day'
                        : `Overdue by ${overdue} days`;
                    dueTone = 'text-red-700 dark:text-red-400 font-medium';
                  } else if (daysUntil === 0) {
                    dueNote = 'Due today';
                    dueTone = 'text-red-700 dark:text-red-400 font-medium';
                  } else if (daysUntil === 1) {
                    dueNote = 'Due tomorrow';
                    dueTone = 'text-amber-700 dark:text-amber-400 font-medium';
                  } else {
                    dueNote = `Due in ${daysUntil} days`;
                    dueTone = 'text-amber-700 dark:text-amber-400 font-medium';
                  }
                }

                return (
                  <div
                    key={loan.id}
                    className={`space-y-3 p-4 ${
                      isPaidOff ? 'bg-emerald-50/30 dark:bg-emerald-950/20' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {loan.lenderName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 capitalize">
                          {loan.cadence}
                          {loan.termMonths
                            ? ` · ${loan.termMonths} ${loan.termMonths === 1 ? 'mo' : 'mos'}`
                            : ''}
                          {loan.interestNote ? ` · ${loan.interestNote}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatCurrency(loan.paymentPerPeriod, currency)}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {isPaidOff
                            ? 'Paid Off'
                            : `${formatCurrency(loan.remainingBalance, currency)} left`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        {isPaidOff ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Paid Off</span>
                          </span>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              Due{' '}
                              {loan.nextDueDate
                                ? formatCalendarDate(loan.nextDueDate)
                                : '—'}
                            </span>
                            {dueNote && (
                              <span className={`block text-[11px] ${dueTone}`}>
                                {dueNote}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setScheduleLoan(loan)}
                          aria-label={`Schedule for '${loan.lenderName}'`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 transition-colors whitespace-nowrap"
                        >
                          <CalendarRange className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
                          <span>Schedule</span>
                        </button>
                        {!isPaidOff && (
                          <button
                            type="button"
                            onClick={() => setPayingLoan(loan)}
                            aria-label={`Pay loan '${loan.lenderName}'`}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-700 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 transition-colors whitespace-nowrap"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            <span>Pay Loan</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteLoan(loan.id)}
                          aria-label={`Remove loan '${loan.lenderName}'`}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm" data-testid="current-loans-table">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-400">
                    <th className="px-4 py-2.5">Lender / Source</th>
                    <th className="px-4 py-2.5 text-right">Still Owed</th>
                    <th className="px-4 py-2.5 text-right">Payment &amp; Frequency</th>
                    <th className="px-4 py-2.5">Next Due Date</th>
                    <th className="px-4 py-2.5">Note</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1a2824]">
                  {paginatedLoans.items.map((loan) => {
                    const schedule = buildLoanSchedule(loan, entries);
                    const isPaidOff = (Number(loan.remainingBalance) || 0) <= 0;
                    const daysUntil = isPaidOff ? null : getDaysUntilDue(loan.nextDueDate);
                    let dueNote: string | null = null;
                    let dueTone = 'text-slate-500 dark:text-slate-400';
                    if (daysUntil !== null && daysUntil <= 3) {
                      if (daysUntil < 0) {
                        const overdue = Math.abs(daysUntil);
                        dueNote =
                          overdue === 1
                            ? 'Overdue by 1 day'
                            : `Overdue by ${overdue} days`;
                        dueTone = 'text-red-700 dark:text-red-400 font-medium';
                      } else if (daysUntil === 0) {
                        dueNote = 'Due today';
                        dueTone = 'text-red-700 dark:text-red-400 font-medium';
                      } else if (daysUntil === 1) {
                        dueNote = 'Due tomorrow';
                        dueTone = 'text-amber-700 dark:text-amber-400 font-medium';
                      } else {
                        dueNote = `Due in ${daysUntil} days`;
                        dueTone = 'text-amber-700 dark:text-amber-400 font-medium';
                      }
                    }

                    return (
                      <tr
                        key={loan.id}
                        className={
                          isPaidOff
                            ? 'bg-emerald-50/30 hover:bg-emerald-50/50 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/35'
                            : 'hover:bg-slate-50/80 dark:hover:bg-[#15211e]'
                        }
                      >
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {loan.lenderName}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                          <span
                            className={
                              isPaidOff
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }
                          >
                            {formatCurrency(loan.remainingBalance, currency)}
                          </span>
                          {isPaidOff && (
                            <span className="block font-sans text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              Paid Off
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <span className="font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrency(loan.paymentPerPeriod, currency)}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                            {loan.cadence}
                            {loan.termMonths
                              ? ` · ${loan.termMonths} ${loan.termMonths === 1 ? 'mo' : 'mos'}`
                              : ''}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                          {isPaidOff ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Paid Off</span>
                            </span>
                          ) : (
                            <>
                              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {loan.nextDueDate
                                  ? formatCalendarDate(loan.nextDueDate)
                                  : '—'}
                              </span>
                              {dueNote && (
                                <span className={`block text-[11px] ${dueTone}`}>
                                  {dueNote}
                                </span>
                              )}
                              {schedule.paidInstallmentsCount > 0 && (
                                <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                  {schedule.paidInstallmentsCount}/{schedule.installments.length} paid
                                </span>
                              )}
                            </>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                          {loan.interestNote || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setScheduleLoan(loan)}
                              aria-label={`Schedule for '${loan.lenderName}'`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap"
                            >
                              <CalendarRange className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
                              <span>Schedule</span>
                            </button>
                            {!isPaidOff && (
                              <button
                                type="button"
                                onClick={() => setPayingLoan(loan)}
                                aria-label={`Pay loan '${loan.lenderName}'`}
                                className="inline-flex items-center gap-1 rounded-lg border border-teal-700 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                <span>Pay Loan</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteLoan(loan.id)}
                              aria-label={`Remove loan '${loan.lenderName}'`}
                              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-red-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-red-400 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <PaginationControls
              currentPage={paginatedLoans.currentPage}
              totalPages={paginatedLoans.totalPages}
              totalItems={paginatedLoans.totalItems}
              startIndex={paginatedLoans.startIndex}
              endIndex={paginatedLoans.endIndex}
              onPageChange={setLoansPage}
              ariaLabel="Current loans pagination"
              testId="current-loans-pagination"
            />
          </>
        )}
      </section>

      {/* Loan Payment History Table */}
      <section
        aria-label="Loan payment history"
        data-testid="loan-payment-history-section"
        className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#1f302b]">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Loan Payment History
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {paymentHistory.length}{' '}
            {paymentHistory.length === 1 ? 'payment' : 'payments'}
          </span>
        </div>

        {paymentHistory.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No loan payments recorded yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Payments logged via Pay Loan, Record Transaction, or Chat with Zard appear here—and stay in your history even if a loan is removed.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked History Cards */}
            <div className="divide-y divide-slate-100 dark:divide-[#1a2824] md:hidden">
              {paginatedHistory.items.map((row) => (
                <div
                  key={row.entry.id}
                  className="flex items-start justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {row.lenderLabel}
                        {row.isLoanRemoved && (
                          <span className="ml-1 text-[11px] font-normal text-slate-400 dark:text-slate-500">
                            (Loan removed)
                          </span>
                        )}
                        {!row.isLoanRemoved && row.isPaidOff && (
                          <span className="ml-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            · Paid Off
                          </span>
                        )}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                        {formatCalendarDate(row.entry.dateLabel)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 break-words">
                      {row.entry.description}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                    {formatCurrency(row.entry.amount, currency)}
                  </span>
                </div>
              ))}
            </div>

            {/* Desktop History Table */}
            <div className="hidden overflow-x-auto md:block">
              <table
                className="w-full border-collapse text-left text-sm"
                data-testid="loan-payment-history-table"
              >
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-400">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Loan / Status</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1a2824]">
                  {paginatedHistory.items.map((row) => (
                    <tr
                      key={row.entry.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#15211e] transition-colors"
                    >
                      <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums">
                        {formatCalendarDate(row.entry.dateLabel)}
                      </td>
                      <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {row.lenderLabel}
                        </span>
                        {row.isLoanRemoved && (
                          <span className="ml-1.5 text-[11px] font-normal text-slate-400 dark:text-slate-500">
                            (Loan removed)
                          </span>
                        )}
                        {!row.isLoanRemoved && row.isPaidOff && (
                          <span className="ml-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            · Paid Off
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200">
                        {row.entry.description}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrency(row.entry.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PaginationControls
              currentPage={paginatedHistory.currentPage}
              totalPages={paginatedHistory.totalPages}
              totalItems={paginatedHistory.totalItems}
              startIndex={paginatedHistory.startIndex}
              endIndex={paginatedHistory.endIndex}
              onPageChange={setHistoryPage}
              ariaLabel="Loan payment history pagination"
              testId="loan-history-pagination"
            />
          </>
        )}
      </section>

      {/* Check If a New Loan Fits (2 inputs: Loan Amount + Payment) */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Check If a New Loan Fits
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Type a possible loan below to see live how it changes your{' '}
              {cadence === 'daily' ? 'daily' : cadence === 'weekly' ? 'weekly' : 'all-time'} money left over. Chat with Zard includes any numbers here automatically.
            </p>
          </div>
          <button
            type="button"
            disabled={!hasProposedLoanInput(proposedLoan)}
            onClick={() =>
              onChangeProposedLoan({
                enabled: false,
                principalAmount: 0,
                paymentPerPeriod: 0,
                purpose: '',
              })
            }
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0 sm:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>Clear Test</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="proposed-principal"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              New Loan Amount ({currency})
            </label>
            <input
              id="proposed-principal"
              type="number"
              min="0"
              step="0.01"
              value={proposedLoan.principalAmount || ''}
              onChange={(e) => {
                const nextPrincipal = Math.max(0, Number(e.target.value) || 0);
                const next: ProposedLoan = {
                  ...proposedLoan,
                  principalAmount: nextPrincipal,
                  purpose: '',
                };
                onChangeProposedLoan({
                  ...next,
                  enabled: hasProposedLoanInput(next),
                });
              }}
              placeholder="0.00"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </div>

          <div>
            <label
              htmlFor="proposed-payment"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              {cadence === 'daily' ? 'Daily' : 'Weekly'} Payment ({currency})
            </label>
            <input
              id="proposed-payment"
              type="number"
              min="0"
              step="0.01"
              value={proposedLoan.paymentPerPeriod || ''}
              onChange={(e) => {
                const nextPayment = Math.max(0, Number(e.target.value) || 0);
                const next: ProposedLoan = {
                  ...proposedLoan,
                  paymentPerPeriod: nextPayment,
                  purpose: '',
                };
                onChangeProposedLoan({
                  ...next,
                  enabled: hasProposedLoanInput(next),
                });
              }}
              placeholder="0.00"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </div>
        </div>

        {/* Before / After Comparison Table */}
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-[#1f302b]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className={`text-xs font-semibold ${statusMeta.color}`}>
              {statusMeta.label}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {statusMeta.detail}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-[#1f302b] dark:text-slate-400">
                  <th className="py-2 pr-4">Number</th>
                  <th className="py-2 px-4 text-right">Right Now</th>
                  <th className="py-2 pl-4 text-right">With New Loan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-sm tabular-nums dark:divide-[#1a2824]">
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-700 dark:text-slate-300">
                    Total {cadence === 'daily' ? 'Daily' : 'Weekly'} Loan Payments
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-900 dark:text-slate-100">
                    {formatCurrency(summary.existingLoanPayments, currency)}
                  </td>
                  <td className="py-2.5 pl-4 text-right font-medium text-slate-900 dark:text-slate-100">
                    {formatCurrency(summary.projectedLoanPaymentsWithNew, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-700 dark:text-slate-300">
                    Loan % of Sales
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-900 dark:text-slate-100">
                    {summary.debtToIncomePercent}%
                  </td>
                  <td
                    className={`py-2.5 pl-4 text-right font-medium ${
                      summary.projectedDebtToIncomePercent > 25
                        ? 'text-red-700 dark:text-red-400'
                        : summary.projectedDebtToIncomePercent > 15
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {summary.projectedDebtToIncomePercent}%
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-700 dark:text-slate-300">
                    Money Left Over (After Home &amp; Loans)
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-900 dark:text-slate-100">
                    {formatCurrency(summary.netSurplusAfterHouseholdAndLoans, currency)}
                  </td>
                  <td
                    className={`py-2.5 pl-4 text-right font-medium ${
                      summary.projectedSurplusWithNewLoan < 0
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {formatCurrency(summary.projectedSurplusWithNewLoan, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <PayLoanModal
        loan={payingLoan}
        entries={entries}
        currency={currency}
        onClose={() => setPayingLoan(null)}
        onConfirmPayment={onPayLoan}
      />

      <LoanScheduleModal
        loan={scheduleLoan}
        entries={entries}
        currency={currency}
        onClose={() => setScheduleLoan(null)}
        onPayLoan={(loanToPay) => setPayingLoan(loanToPay)}
      />
    </div>
  );
}

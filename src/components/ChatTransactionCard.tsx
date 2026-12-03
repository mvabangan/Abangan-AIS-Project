import { useState } from 'react';
import { Check, CheckCircle2, X } from 'lucide-react';
import type {
  BudgetEntry,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  SavingsGoal,
  SavingsWithdrawalDestination,
} from '../types/advisor.ts';
import {
  DEFAULT_CATEGORIES,
  formatCalendarDate,
  formatCurrency,
  getAvailableMoneyLeftOverForDeposit,
  isSavingsCategory,
  validateTransactionLinks,
  type ParsedChatTransaction,
} from '../utils/finance.ts';

export interface ChatTransactionState {
  parsed: ParsedChatTransaction;
  chosenCategory: CategoryDefinition | null;
  selectedLoanId: string;
  selectedSavingsGoalId: string;
  savingsDestination?: SavingsWithdrawalDestination | '';
  status: 'needs_category' | 'confirming' | 'saved' | 'cancelled';
  savedMessage?: string;
}

interface ChatTransactionCardProps {
  tx: ChatTransactionState;
  categories: CategoryDefinition[];
  entries?: BudgetEntry[];
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  currency: CurrencyCode;
  compact?: boolean;
  onSelectCategory: (cat: CategoryDefinition) => void;
  onChangeLoanId: (loanId: string) => void;
  onChangeSavingsGoalId: (goalId: string) => void;
  onChangeSavingsDestination?: (dest: SavingsWithdrawalDestination) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onAskAsQuestion?: () => void;
}

export function ChatTransactionCard({
  tx,
  categories,
  entries = [],
  loans,
  savingsGoals,
  currency,
  compact = false,
  onSelectCategory,
  onChangeLoanId,
  onChangeSavingsGoalId,
  onChangeSavingsDestination,
  onConfirm,
  onCancel,
  onAskAsQuestion,
}: ChatTransactionCardProps) {
  const [linkError, setLinkError] = useState<string | null>(null);
  const activeLoans = loans.filter((l) => (Number(l.remainingBalance) || 0) > 0);

  if (tx.status === 'saved') {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
        <div className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <p className="font-medium leading-relaxed">
            {tx.savedMessage || 'Transaction saved to your store log.'}
          </p>
        </div>
      </div>
    );
  }

  if (tx.status === 'cancelled') {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-400">
        Cancelled — nothing was saved.
      </div>
    );
  }

  const candidateCategories =
    tx.parsed.matchedCategories.length > 0
      ? tx.parsed.matchedCategories
      : categories;

  if (tx.status === 'needs_category' || !tx.chosenCategory) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2.5 dark:border-[#243833] dark:bg-[#0d1412]">
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            Which category did you mean?
          </p>
          <p className="mt-0.5 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {formatCurrency(tx.parsed.amount, currency)} · {tx.parsed.description} ·{' '}
            {formatCalendarDate(tx.parsed.dateIso)}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {candidateCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-teal-700 hover:bg-teal-50/70 hover:text-teal-900 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-200 transition-colors"
            >
              {cat.label}{' '}
              <span className="text-[11px] text-slate-400 dark:text-slate-400">
                ({cat.flow === 'income' ? 'Money In' : 'Money Out'})
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 dark:border-[#1f302b]">
          {onAskAsQuestion && (
            <button
              type="button"
              onClick={onAskAsQuestion}
              className="text-[11px] font-medium text-teal-700 hover:underline dark:text-emerald-400"
            >
              Ask as a money question instead
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="ml-auto rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300 dark:hover:bg-[#1c2b27]"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  const chosen = tx.chosenCategory;
  const savingsKind = isSavingsCategory(chosen.id, categories);
  const isSavingsTransfer = savingsKind !== null;
  const isSavingsWithdrawal = savingsKind === 'withdrawal';
  const isSpendFromSavings =
    isSavingsWithdrawal && tx.savingsDestination === 'spend_from_savings';
  const isIncome = isSpendFromSavings ? false : chosen.flow === 'income';
  const isLoanPayment = chosen.id === 'loan_payment' || chosen.costBucket === 'loan_payment';

  const missingActiveLoan = isLoanPayment && activeLoans.length === 0;
  const missingSavingsGoal = isSavingsTransfer && savingsGoals.length === 0;
  const isBlockedMissingTarget = missingActiveLoan || missingSavingsGoal;

  const availableMoneyLeftOver =
    savingsKind === 'deposit'
      ? getAvailableMoneyLeftOverForDeposit(
          entries,
          loans,
          categories,
          tx.parsed.dateIso,
        )
      : 0;

  const handleConfirmClick = () => {
    const validation = validateTransactionLinks({
      categoryId: chosen.id,
      categories,
      loans,
      savingsGoals,
      selectedLoanId: tx.selectedLoanId,
      selectedSavingsGoalId: tx.selectedSavingsGoalId,
      amount: tx.parsed.amount,
      entries,
      entryDate: tx.parsed.dateIso,
      savingsDestination: isSavingsWithdrawal ? tx.savingsDestination ?? '' : undefined,
      requireWithdrawalDestination: isSavingsWithdrawal,
      currency,
    });
    if (!validation.valid) {
      setLinkError(
        validation.error ??
          'Please check the linked loan, savings goal, and available balance.',
      );
      return;
    }
    setLinkError(null);
    onConfirm();
  };

  return (
    <div
      data-testid="chat-tx-confirmation"
      className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs shadow-xs space-y-3 dark:border-[#243833] dark:bg-[#111a18] dark:shadow-none"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-900 dark:text-slate-50">
          Confirm Transaction
        </span>
        <span
          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
            isSpendFromSavings
              ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
              : isIncome
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
          }`}
        >
          {isSpendFromSavings ? 'Paid from Savings' : isIncome ? 'Money In' : 'Money Out'}
        </span>
      </div>

      <dl
        className={`grid gap-2 text-xs ${
          compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Category</dt>
          <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
            {isSpendFromSavings ? 'Savings Purchase' : chosen.label}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Amount</dt>
          <dd
            className={`mt-0.5 font-mono font-semibold tabular-nums ${
              isSpendFromSavings
                ? 'text-teal-700 dark:text-emerald-300'
                : isIncome
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {isSpendFromSavings ? '' : isIncome ? '+' : '-'}
            {formatCurrency(tx.parsed.amount, currency)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Date</dt>
          <dd className="mt-0.5 font-mono text-slate-800 dark:text-slate-200 tabular-nums">
            {formatCalendarDate(tx.parsed.dateIso)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Description</dt>
          <dd className="mt-0.5 text-slate-800 dark:text-slate-200 truncate">
            {tx.parsed.description}
          </dd>
        </div>
      </dl>

      {isLoanPayment && (
        <div className="space-y-1 border-t border-slate-100 pt-2.5 dark:border-[#1c2b27]">
          <label
            htmlFor={`chat-loan-select-${tx.parsed.dateIso}-${tx.parsed.amount}`}
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
          >
            Which loan is this payment for?
          </label>
          {activeLoans.length === 0 ? (
            <p
              role="alert"
              className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300"
            >
              No active loans with a remaining balance. Please add an active loan in My Loans first, or cancel this transaction.
            </p>
          ) : (
            <select
              id={`chat-loan-select-${tx.parsed.dateIso}-${tx.parsed.amount}`}
              value={tx.selectedLoanId}
              onChange={(e) => {
                onChangeLoanId(e.target.value);
                if (linkError) setLinkError(null);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100"
            >
              <option value="">Select an active loan...</option>
              {activeLoans.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lenderName} ({formatCurrency(l.remainingBalance, currency)} left)
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {isSavingsTransfer && (
        <div className="space-y-2 border-t border-slate-100 pt-2.5 dark:border-[#1c2b27]">
          <div className="space-y-1">
            <label
              htmlFor={`chat-savings-select-${tx.parsed.dateIso}-${tx.parsed.amount}`}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Which Savings Goal?
            </label>
            {savingsGoals.length === 0 ? (
              <p
                role="alert"
                className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300"
              >
                No active savings goals yet. Please create a savings goal first instead of saving an unlinked transaction, or cancel.
              </p>
            ) : (
              <>
                <select
                  id={`chat-savings-select-${tx.parsed.dateIso}-${tx.parsed.amount}`}
                  value={tx.selectedSavingsGoalId}
                  onChange={(e) => {
                    onChangeSavingsGoalId(e.target.value);
                    if (linkError) setLinkError(null);
                  }}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100"
                >
                  <option value="">Select a savings goal...</option>
                  {savingsGoals.map((goal) => (
                    <option key={goal.id} value={goal.id}>
                      {goal.name} ({formatCurrency(goal.currentAmount, currency)} /{' '}
                      {formatCurrency(goal.targetAmount, currency)})
                    </option>
                  ))}
                </select>
                {savingsKind === 'deposit' && (
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Available Money Left Over: {formatCurrency(Math.max(0, availableMoneyLeftOver), currency)}
                  </p>
                )}
              </>
            )}
          </div>

          {isSavingsWithdrawal && savingsGoals.length > 0 && (
            <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50/70 p-2.5 dark:border-[#243833] dark:bg-[#0d1412]">
              <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                Where is this withdrawn savings money going?
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onChangeSavingsDestination?.('return_to_cash');
                    if (linkError) setLinkError(null);
                  }}
                  aria-pressed={tx.savingsDestination === 'return_to_cash'}
                  className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                    tx.savingsDestination === 'return_to_cash'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#111a18] dark:text-slate-300'
                  }`}
                >
                  <span className="block font-semibold">Return to Money Left Over</span>
                  <span className="block opacity-80">
                    Adds +{formatCurrency(tx.parsed.amount, currency)} back to Money Left Over
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeSavingsDestination?.('spend_from_savings');
                    if (linkError) setLinkError(null);
                  }}
                  aria-pressed={tx.savingsDestination === 'spend_from_savings'}
                  className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                    tx.savingsDestination === 'spend_from_savings'
                      ? 'border-teal-700 bg-teal-50 text-teal-950 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#111a18] dark:text-slate-300'
                  }`}
                >
                  <span className="block font-semibold">Spend / Purchase Using Savings</span>
                  <span className="block opacity-80">
                    Pays from savings only (no change to Money Left Over)
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {linkError && (
        <p role="alert" className="text-[11px] font-medium text-red-700 dark:text-red-400">
          {linkError}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5 dark:border-[#1c2b27]">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
        >
          <X className="h-3.5 w-3.5" />
          <span>Cancel</span>
        </button>
        <button
          type="button"
          disabled={isBlockedMissingTarget}
          onClick={handleConfirmClick}
          className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Confirm &amp; Save</span>
        </button>
      </div>
    </div>
  );
}

export function buildChatSavedEntry(
  tx: ChatTransactionState,
  loans: LoanObligation[],
  savingsGoals: SavingsGoal[],
  currency: CurrencyCode,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
  entries: BudgetEntry[] = [],
): { entry: Omit<BudgetEntry, 'id'>; confirmationText: string } | null {
  const chosen = tx.chosenCategory;
  if (!chosen) return null;
  const savingsKind = isSavingsCategory(chosen.id, categories);
  const isSavingsWithdrawal = savingsKind === 'withdrawal';

  const validation = validateTransactionLinks({
    categoryId: chosen.id,
    categories,
    loans,
    savingsGoals,
    selectedLoanId: tx.selectedLoanId,
    selectedSavingsGoalId: tx.selectedSavingsGoalId,
    amount: tx.parsed.amount,
    entries,
    entryDate: tx.parsed.dateIso,
    savingsDestination: isSavingsWithdrawal ? tx.savingsDestination ?? '' : undefined,
    requireWithdrawalDestination: isSavingsWithdrawal,
    currency,
  });
  if (!validation.valid) return null;

  const isLoan = chosen.id === 'loan_payment' || chosen.costBucket === 'loan_payment';
  const isSavings = savingsKind !== null;

  const linkedLoan =
    isLoan && tx.selectedLoanId
      ? loans.find((l) => l.id === tx.selectedLoanId)
      : undefined;
  const linkedGoal =
    isSavings && tx.selectedSavingsGoalId
      ? savingsGoals.find((g) => g.id === tx.selectedSavingsGoalId)
      : undefined;

  const isSpendFromSavings =
    isSavingsWithdrawal && tx.savingsDestination === 'spend_from_savings';
  const finalCategory = isSpendFromSavings ? 'savings_spend' : chosen.id;

  const sign = isSpendFromSavings ? '' : chosen.flow === 'income' ? '+' : '-';
  const entry: Omit<BudgetEntry, 'id'> = {
    dateLabel: tx.parsed.dateIso,
    category: finalCategory,
    description: tx.parsed.description,
    amount: tx.parsed.amount,
    ...(linkedLoan ? { loanId: linkedLoan.id, loanName: linkedLoan.lenderName } : {}),
    ...(linkedGoal ? { savingsGoalId: linkedGoal.id } : {}),
    ...(isSavingsWithdrawal && tx.savingsDestination
      ? { savingsDestination: tx.savingsDestination }
      : {}),
  };

  const targetNote = linkedLoan
    ? ` (${linkedLoan.lenderName})`
    : linkedGoal
      ? ` (${linkedGoal.name})`
      : '';
  const displayLabel = isSpendFromSavings ? 'Savings Purchase' : chosen.label;
  const confirmationText = `Saved ${sign}${formatCurrency(tx.parsed.amount, currency)} under ${displayLabel}${targetNote} for ${formatCalendarDate(tx.parsed.dateIso)}.`;
  return { entry, confirmationText };
}

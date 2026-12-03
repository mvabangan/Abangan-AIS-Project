import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Pencil, X } from 'lucide-react';
import type {
  BudgetEntry,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  SavingsGoal,
  SavingsWithdrawalDestination,
  TransactionFlow,
} from '../types/advisor.ts';
import {
  formatCurrency,
  getAvailableMoneyLeftOverForDeposit,
  getAvailableSavingsBalanceForGoal,
  getCategoryMeta,
  getSavingsEntryKind,
  getTodayIsoDate,
  isSavingsCategory,
  validateTransactionLinks,
} from '../utils/finance.ts';

interface EditEntryModalProps {
  entry: BudgetEntry | null;
  currency: CurrencyCode;
  categories: CategoryDefinition[];
  entries: BudgetEntry[];
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  onClose: () => void;
  onSaveEntry: (updated: BudgetEntry) => void;
}

export function EditEntryModal({
  entry,
  currency,
  categories,
  entries,
  loans,
  savingsGoals,
  onClose,
  onSaveEntry,
}: EditEntryModalProps) {
  const [flow, setFlow] = useState<TransactionFlow>('expense');
  const [dateLabel, setDateLabel] = useState(getTodayIsoDate());
  const [category, setCategory] = useState('');
  const [selectedLoanId, setSelectedLoanId] = useState('');
  const [selectedSavingsGoalId, setSelectedSavingsGoalId] = useState('');
  const [savingsDestination, setSavingsDestination] = useState<
    SavingsWithdrawalDestination | ''
  >('');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) return;
    const savingsKind = getSavingsEntryKind(entry, categories);
    if (savingsKind === 'spend') {
      setFlow('income');
      setCategory('savings_withdrawal');
      setSavingsDestination('spend_from_savings');
    } else {
      const meta = getCategoryMeta(entry.category, categories);
      setFlow(meta.flow);
      setCategory(entry.category);
      setSavingsDestination(
        savingsKind === 'withdrawal'
          ? entry.savingsDestination ?? 'return_to_cash'
          : '',
      );
    }
    setDateLabel(entry.dateLabel || getTodayIsoDate());
    setSelectedLoanId(entry.loanId ?? '');
    setSelectedSavingsGoalId(entry.savingsGoalId ?? '');
    setAmountInput(String(entry.amount));
    setDescription(entry.description);
    setError(null);
  }, [entry, categories]);

  const flowCategories = useMemo(
    () => categories.filter((c) => c.flow === flow),
    [categories, flow],
  );

  const availableMoneyLeftOver = useMemo(
    () =>
      entry
        ? getAvailableMoneyLeftOverForDeposit(
            entries,
            loans,
            categories,
            dateLabel,
            entry.id,
          )
        : 0,
    [entry, entries, loans, categories, dateLabel],
  );

  if (!entry) return null;

  const activeCategory = flowCategories.some((c) => c.id === category)
    ? category
    : (flowCategories[0]?.id ?? '');

  const isLoanPayment = flow === 'expense' && activeCategory === 'loan_payment';
  const savingsKind = isSavingsCategory(activeCategory, categories);
  const isSavingsTransfer = savingsKind !== null;
  const isSavingsWithdrawal = savingsKind === 'withdrawal';

  const selectedGoal = selectedSavingsGoalId
    ? savingsGoals.find((g) => g.id === selectedSavingsGoalId)
    : undefined;
  const selectedGoalAvailable = selectedGoal
    ? getAvailableSavingsBalanceForGoal(selectedGoal, entries, categories, entry.id)
    : 0;

  const handleFlowChange = (nextFlow: TransactionFlow) => {
    setFlow(nextFlow);
    const firstMatch = categories.find((c) => c.flow === nextFlow);
    if (firstMatch) {
      setCategory(firstMatch.id);
    }
    setSelectedLoanId('');
    setSelectedSavingsGoalId('');
    setSavingsDestination('');
    setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amountInput);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter an amount greater than zero.');
      return;
    }
    if (!description.trim()) {
      setError('Please enter a short description.');
      return;
    }

    const effectiveDate = dateLabel.trim() || getTodayIsoDate();
    const validation = validateTransactionLinks({
      categoryId: activeCategory,
      categories,
      loans,
      savingsGoals,
      selectedLoanId,
      selectedSavingsGoalId,
      amount: numericAmount,
      entries,
      entryDate: effectiveDate,
      editingEntryId: entry.id,
      savingsDestination: isSavingsWithdrawal ? savingsDestination : undefined,
      requireWithdrawalDestination: isSavingsWithdrawal,
      currency,
    });
    if (!validation.valid) {
      setError(
        validation.error ??
          'Please check the linked loan, savings goal, and available balance.',
      );
      return;
    }

    const matchedLoan =
      isLoanPayment && selectedLoanId
        ? loans.find((l) => l.id === selectedLoanId)
        : undefined;

    const finalCategory =
      isSavingsWithdrawal && savingsDestination === 'spend_from_savings'
        ? 'savings_spend'
        : activeCategory;

    onSaveEntry({
      id: entry.id,
      dateLabel: effectiveDate,
      category: finalCategory,
      description: description.trim(),
      amount: numericAmount,
      ...(isLoanPayment && selectedLoanId
        ? {
            loanId: selectedLoanId,
            loanName: matchedLoan?.lenderName ?? entry.loanName,
          }
        : {}),
      ...(isSavingsTransfer && selectedSavingsGoalId
        ? { savingsGoalId: selectedSavingsGoalId }
        : {}),
      ...(isSavingsWithdrawal && savingsDestination
        ? { savingsDestination }
        : {}),
    });
    onClose();
  };

  const inputClassName =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-entry-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-[#1f302b] dark:bg-[#111a18]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[#1f302b]">
          <div className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
            <h2
              id="edit-entry-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
            >
              Edit Transaction
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit transaction dialog"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1a2925] dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleFlowChange('income')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                flow === 'income'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-[#243833] dark:bg-[#0d1412] dark:text-slate-400'
              }`}
            >
              Money In
            </button>
            <button
              type="button"
              onClick={() => handleFlowChange('expense')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                flow === 'expense'
                  ? 'border-amber-600 bg-amber-50 text-amber-950 dark:border-amber-600 dark:bg-amber-950/45 dark:text-amber-200'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-[#243833] dark:bg-[#0d1412] dark:text-slate-400'
              }`}
            >
              Money Out
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-entry-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Date
              </label>
              <input
                id="edit-entry-date"
                type="date"
                value={dateLabel}
                onChange={(e) => {
                  setDateLabel(e.target.value);
                  setError(null);
                }}
                className={inputClassName}
              />
            </div>

            <div>
              <label
                htmlFor="edit-entry-amount"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Amount ({currency})
              </label>
              <input
                id="edit-entry-amount"
                type="number"
                step="0.01"
                min="0"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setError(null);
                }}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-entry-category"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Category
            </label>
            <select
              id="edit-entry-category"
              value={activeCategory}
              onChange={(e) => {
                setCategory(e.target.value);
                setSavingsDestination('');
                setError(null);
              }}
              className={inputClassName}
            >
              {flowCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          {isLoanPayment && loans.length > 0 && (
            <div>
              <label
                htmlFor="edit-entry-loan"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Which Loan?
              </label>
              <select
                id="edit-entry-loan"
                value={selectedLoanId}
                onChange={(e) => {
                  setSelectedLoanId(e.target.value);
                  setError(null);
                }}
                className={inputClassName}
              >
                <option value="">Select loan...</option>
                {loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lenderName} ({formatCurrency(l.remainingBalance, currency)} left)
                  </option>
                ))}
              </select>
            </div>
          )}

          {isSavingsTransfer && savingsGoals.length > 0 && (
            <div>
              <label
                htmlFor="edit-entry-savings-goal"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Which Savings Goal?
              </label>
              <select
                id="edit-entry-savings-goal"
                value={selectedSavingsGoalId}
                onChange={(e) => {
                  setSelectedSavingsGoalId(e.target.value);
                  setError(null);
                }}
                className={inputClassName}
              >
                <option value="">Select savings goal...</option>
                {savingsGoals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.name} ({formatCurrency(goal.currentAmount, currency)} saved)
                  </option>
                ))}
              </select>
              {savingsKind === 'deposit' && (
                <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Available Money Left Over: {formatCurrency(Math.max(0, availableMoneyLeftOver), currency)}
                </p>
              )}
              {isSavingsWithdrawal && selectedGoal && (
                <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Available in {selectedGoal.name}: {formatCurrency(selectedGoalAvailable, currency)}
                </p>
              )}
            </div>
          )}

          {isSavingsWithdrawal && (
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-[#243833] dark:bg-[#0d1412]">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Where does this withdrawn savings money go?
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSavingsDestination('return_to_cash');
                    setError(null);
                  }}
                  aria-pressed={savingsDestination === 'return_to_cash'}
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    savingsDestination === 'return_to_cash'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#111a18] dark:text-slate-300'
                  }`}
                >
                  <span className="block font-semibold">Return to Money Left Over</span>
                  <span className="mt-0.5 block text-[11px] opacity-80">
                    Adds the withdrawn amount back (+amount) to Money Left Over.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavingsDestination('spend_from_savings');
                    setError(null);
                  }}
                  aria-pressed={savingsDestination === 'spend_from_savings'}
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    savingsDestination === 'spend_from_savings'
                      ? 'border-teal-700 bg-teal-50 text-teal-950 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#111a18] dark:text-slate-300'
                  }`}
                >
                  <span className="block font-semibold">Spend / Purchase Using Savings</span>
                  <span className="mt-0.5 block text-[11px] opacity-80">
                    Deducts only from the savings goal without double-deducting Money Left Over.
                  </span>
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="edit-entry-description"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Description
            </label>
            <input
              id="edit-entry-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputClassName}
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3.5 dark:border-[#1f302b]">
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
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

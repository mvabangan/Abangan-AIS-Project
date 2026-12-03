import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowRight,
  ArrowUpCircle,
  CheckCircle2,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  BudgetCadence,
  BudgetEntry,
  CategoryDefinition,
  CurrencyCode,
  EntryCategory,
  LoanObligation,
  SavingsGoal,
  SavingsWithdrawalDestination,
  TransactionFlow,
} from '../types/advisor.ts';
import {
  DEFAULT_PAGE_SIZE,
  formatCalendarDate,
  formatCurrency,
  getAvailableMoneyLeftOverForDeposit,
  getAvailableSavingsBalanceForGoal,
  getEntryDisplayInfo,
  getTodayIsoDate,
  isSavingsCategory,
  paginateItems,
  validateTransactionLinks,
} from '../utils/finance.ts';
import { EditEntryModal } from './EditEntryModal.tsx';
import { ManageCategoriesModal } from './ManageCategoriesModal.tsx';
import { PaginationControls } from './PaginationControls.tsx';

export interface AddEntryPrefill {
  id: string;
  flow: TransactionFlow;
  category: EntryCategory;
  amount?: number;
  description?: string;
  dateLabel?: string;
  savingsGoalId?: string;
  reminderId?: string;
  reminderOccurrenceDate?: string;
}

interface AddEntryViewProps {
  cadence: BudgetCadence;
  currency: CurrencyCode;
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  prefill?: AddEntryPrefill | null;
  onConsumePrefill?: (reminderId?: string, occurrenceDate?: string) => void;
  onAddEntry: (entry: Omit<BudgetEntry, 'id'>) => void;
  onUpdateEntry: (entry: BudgetEntry) => void;
  onDeleteEntry: (id: string) => void;
  onAddCategory: (label: string, flow: TransactionFlow) => { ok: boolean; error?: string };
  onDeleteCategory: (id: string) => { ok: boolean; error?: string };
  onGoToDashboard: () => void;
  onGoToLoans: () => void;
  onGoToSavings: () => void;
}

export function AddEntryView({
  cadence,
  currency,
  entries,
  categories,
  loans,
  savingsGoals,
  prefill = null,
  onConsumePrefill,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onAddCategory,
  onDeleteCategory,
  onGoToDashboard,
  onGoToLoans,
  onGoToSavings,
}: AddEntryViewProps) {
  const [flow, setFlow] = useState<TransactionFlow>('income');
  const [dateLabel, setDateLabel] = useState(() => getTodayIsoDate());
  const [manageCatsOpen, setManageCatsOpen] = useState(false);

  const flowCategories = useMemo(
    () => categories.filter((c) => c.flow === flow),
    [categories, flow],
  );

  const activeLoans = useMemo(
    () => loans.filter((loan) => (Number(loan.remainingBalance) || 0) > 0),
    [loans],
  );

  const [category, setCategory] = useState<EntryCategory>(
    () => categories.find((c) => c.flow === 'income')?.id ?? 'income',
  );
  const [selectedLoanId, setSelectedLoanId] = useState('');
  const [selectedSavingsGoalId, setSelectedSavingsGoalId] = useState('');
  const [savingsDestination, setSavingsDestination] = useState<
    SavingsWithdrawalDestination | ''
  >('');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [activeReminderLink, setActiveReminderLink] = useState<{
    reminderId: string;
    occurrenceDate: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastAddedMessage, setLastAddedMessage] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<BudgetEntry | null>(null);
  const [recentPage, setRecentPage] = useState(1);

  useEffect(() => {
    if (!prefill) return;
    setFlow(prefill.flow);
    setCategory(prefill.category);
    if (prefill.dateLabel) setDateLabel(prefill.dateLabel);
    if (prefill.amount !== undefined && prefill.amount > 0) {
      setAmountInput(String(prefill.amount));
    } else {
      setAmountInput('');
    }
    setDescription(prefill.description ?? '');
    setSelectedLoanId('');
    setSelectedSavingsGoalId(prefill.savingsGoalId ?? '');
    setSavingsDestination('');
    setActiveReminderLink(
      prefill.reminderId && prefill.reminderOccurrenceDate
        ? {
            reminderId: prefill.reminderId,
            occurrenceDate: prefill.reminderOccurrenceDate,
          }
        : null,
    );
    setFormError(null);
    setLastAddedMessage(null);
  }, [prefill]);

  const paginatedRecent = useMemo(
    () => paginateItems(entries, recentPage, DEFAULT_PAGE_SIZE),
    [entries, recentPage],
  );

  useEffect(() => {
    if (recentPage !== paginatedRecent.currentPage) {
      setRecentPage(paginatedRecent.currentPage);
    }
  }, [recentPage, paginatedRecent.currentPage]);

  const activeCategory = flowCategories.some((c) => c.id === category)
    ? category
    : (flowCategories[0]?.id ?? '');

  const isLoanPayment = flow === 'expense' && activeCategory === 'loan_payment';
  const savingsKind = isSavingsCategory(activeCategory, categories);
  const isSavingsTransfer = savingsKind !== null;
  const isSavingsWithdrawal = savingsKind === 'withdrawal';
  const hasSecondarySelect = isLoanPayment || isSavingsTransfer;

  const availableMoneyLeftOver = useMemo(
    () =>
      getAvailableMoneyLeftOverForDeposit(entries, loans, categories, dateLabel),
    [entries, loans, categories, dateLabel],
  );

  const selectedGoal = selectedSavingsGoalId
    ? savingsGoals.find((g) => g.id === selectedSavingsGoalId)
    : undefined;
  const selectedGoalSaved = selectedGoal
    ? getAvailableSavingsBalanceForGoal(selectedGoal, entries, categories)
    : 0;

  const handleFlowSwitch = (nextFlow: TransactionFlow) => {
    setFlow(nextFlow);
    const firstMatch = categories.find((c) => c.flow === nextFlow);
    if (firstMatch) {
      setCategory(firstMatch.id);
    }
    setSelectedLoanId('');
    setSelectedSavingsGoalId('');
    setSavingsDestination('');
    setFormError(null);
  };

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    if (nextCategory !== 'loan_payment') {
      setSelectedLoanId('');
    }
    const nextSavingsKind = isSavingsCategory(nextCategory, categories);
    if (nextSavingsKind === null) {
      setSelectedSavingsGoalId('');
      setSavingsDestination('');
    } else {
      if (savingsGoals.length === 1 && !selectedSavingsGoalId) {
        setSelectedSavingsGoalId(savingsGoals[0].id);
      }
      if (nextSavingsKind !== 'withdrawal') {
        setSavingsDestination('');
      }
    }
    setFormError(null);
  };

  const handleLoanSelect = (nextLoanId: string) => {
    setSelectedLoanId(nextLoanId);
    const chosenLoan = activeLoans.find((l) => l.id === nextLoanId);
    if (chosenLoan) {
      if (!description.trim() || description.startsWith('Payment to ')) {
        setDescription(`Payment to ${chosenLoan.lenderName}`);
      }
      if (!amountInput.trim() && chosenLoan.paymentPerPeriod > 0) {
        setAmountInput(
          String(Math.min(chosenLoan.paymentPerPeriod, chosenLoan.remainingBalance)),
        );
      }
    }
    setFormError(null);
  };

  const handleSavingsGoalSelect = (nextGoalId: string) => {
    setSelectedSavingsGoalId(nextGoalId);
    const chosenGoal = savingsGoals.find((g) => g.id === nextGoalId);
    if (chosenGoal) {
      if (
        !description.trim() ||
        description.startsWith('Deposit to ') ||
        description.startsWith('Withdrawal from ') ||
        description.startsWith('Purchase from ')
      ) {
        setDescription(
          isSavingsWithdrawal
            ? savingsDestination === 'spend_from_savings'
              ? `Purchase from ${chosenGoal.name}`
              : `Withdrawal from ${chosenGoal.name}`
            : `Deposit to ${chosenGoal.name}`,
        );
      }
    }
    setFormError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amountInput);
    const effectiveDate = dateLabel.trim() || getTodayIsoDate();

    if (!activeCategory) {
      setFormError('Please add or select a category first.');
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Please enter an amount greater than zero.');
      return;
    }

    const linkValidation = validateTransactionLinks({
      categoryId: activeCategory,
      categories,
      loans,
      savingsGoals,
      selectedLoanId,
      selectedSavingsGoalId,
      amount: numericAmount,
      entries,
      entryDate: effectiveDate,
      savingsDestination: isSavingsWithdrawal ? savingsDestination : undefined,
      requireWithdrawalDestination: isSavingsWithdrawal,
      currency,
    });
    if (!linkValidation.valid) {
      setFormError(
        linkValidation.error ??
          'Please check your linked loan, savings goal, or available balance.',
      );
      return;
    }

    const linkedLoan = isLoanPayment
      ? activeLoans.find((l) => l.id === selectedLoanId)
      : undefined;
    const linkedGoal = isSavingsTransfer
      ? savingsGoals.find((g) => g.id === selectedSavingsGoalId)
      : undefined;

    const isSpendFromSavings =
      isSavingsWithdrawal && savingsDestination === 'spend_from_savings';

    const trimmedDesc =
      description.trim() ||
      (linkedLoan
        ? `Payment to ${linkedLoan.lenderName}`
        : linkedGoal
          ? isSpendFromSavings
            ? `Purchase from ${linkedGoal.name}`
            : isSavingsWithdrawal
              ? `Withdrawal from ${linkedGoal.name}`
              : `Deposit to ${linkedGoal.name}`
          : '');

    if (!trimmedDesc) {
      setFormError('Please type a short description for this transaction.');
      return;
    }

    const finalCategory = isSpendFromSavings ? 'savings_spend' : activeCategory;

    onAddEntry({
      dateLabel: effectiveDate,
      category: finalCategory,
      description: trimmedDesc,
      amount: numericAmount,
      ...(linkedLoan ? { loanId: linkedLoan.id, loanName: linkedLoan.lenderName } : {}),
      ...(linkedGoal ? { savingsGoalId: linkedGoal.id } : {}),
      ...(isSavingsWithdrawal && savingsDestination ? { savingsDestination } : {}),
    });

    if (activeReminderLink) {
      onConsumePrefill?.(
        activeReminderLink.reminderId,
        activeReminderLink.occurrenceDate,
      );
      setActiveReminderLink(null);
    } else if (prefill) {
      onConsumePrefill?.();
    }

    setRecentPage(1);

    const sign = isSpendFromSavings ? '' : flow === 'income' ? '+' : '-';
    setLastAddedMessage(
      linkedLoan
        ? `Saved "${trimmedDesc}" (${sign}${formatCurrency(numericAmount, currency)}) and updated ${linkedLoan.lenderName}'s balance.`
        : linkedGoal
          ? isSpendFromSavings
            ? `Saved "${trimmedDesc}" (${formatCurrency(numericAmount, currency)} paid directly from "${linkedGoal.name}") without changing Money Left Over.`
            : `Saved "${trimmedDesc}" (${sign}${formatCurrency(numericAmount, currency)}) and updated "${linkedGoal.name}".`
          : `Saved "${trimmedDesc}" (${sign}${formatCurrency(numericAmount, currency)}) to your store log.`,
    );
    setDescription('');
    setAmountInput('');
    setSelectedLoanId('');
    setSelectedSavingsGoalId('');
    setSavingsDestination('');
    setFormError(null);
  };

  const inputClassName =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20';

  return (
    <div className="space-y-6">
      {/* Compact Record Money In or Money Out Form */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Record Money In or Money Out
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Choose whether money came in or went out for your{' '}
              {cadence === 'all_time' ? 'all-time' : cadence} tracking log.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setManageCatsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
            >
              <FolderPlus className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
              <span>Manage Categories</span>
            </button>
            <button
              type="button"
              onClick={onGoToDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Back to Dashboard</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Two-Button Flow Toggle */}
        <div className="mt-4">
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Transaction Type
          </span>
          <div
            role="group"
            aria-label="Transaction flow"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <button
              type="button"
              onClick={() => handleFlowSwitch('income')}
              aria-pressed={flow === 'income'}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                flow === 'income'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#0d1412] dark:text-slate-400 dark:hover:bg-[#15211e]'
              }`}
            >
              <ArrowDownCircle
                className={`h-4 w-4 ${
                  flow === 'income' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span>Money In (Income)</span>
            </button>

            <button
              type="button"
              onClick={() => handleFlowSwitch('expense')}
              aria-pressed={flow === 'expense'}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                flow === 'expense'
                  ? 'border-amber-600 bg-amber-50 text-amber-950 dark:border-amber-600 dark:bg-amber-950/45 dark:text-amber-200'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#0d1412] dark:text-slate-400 dark:hover:bg-[#15211e]'
              }`}
            >
              <ArrowUpCircle
                className={`h-4 w-4 ${
                  flow === 'expense' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span>Money Out (Expense)</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-3">
            <label
              htmlFor="entry-date"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Date
            </label>
            <input
              id="entry-date"
              type="date"
              value={dateLabel}
              onChange={(e) => {
                setDateLabel(e.target.value);
                if (formError) setFormError(null);
              }}
              className={inputClassName}
            />
          </div>

          <div className={hasSecondarySelect ? 'sm:col-span-3' : 'sm:col-span-5'}>
            <label
              htmlFor="entry-category"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Category ({flow === 'income' ? 'Money In' : 'Money Out'})
            </label>
            <select
              id="entry-category"
              value={activeCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className={inputClassName}
            >
              {flowCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          {isLoanPayment && (
            <div className="sm:col-span-3">
              <label
                htmlFor="entry-loan-id"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Which Loan? <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <select
                id="entry-loan-id"
                required={activeLoans.length > 0}
                value={selectedLoanId}
                onChange={(e) => handleLoanSelect(e.target.value)}
                className={inputClassName}
              >
                <option value="">
                  {activeLoans.length === 0
                    ? 'No active loans'
                    : 'Select an active loan...'}
                </option>
                {activeLoans.map((loan) => (
                  <option key={loan.id} value={loan.id}>
                    {loan.lenderName} ({formatCurrency(loan.remainingBalance, currency)} left)
                  </option>
                ))}
              </select>
            </div>
          )}

          {isSavingsTransfer && (
            <div className="sm:col-span-3">
              <label
                htmlFor="entry-savings-goal-id"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Which Savings Goal?{' '}
                {savingsGoals.length > 0 && (
                  <span className="text-red-600 dark:text-red-400">*</span>
                )}
              </label>
              <select
                id="entry-savings-goal-id"
                required={savingsGoals.length > 0}
                value={selectedSavingsGoalId}
                onChange={(e) => handleSavingsGoalSelect(e.target.value)}
                className={inputClassName}
              >
                <option value="">
                  {savingsGoals.length === 0
                    ? 'No savings goals yet'
                    : 'Select a savings goal...'}
                </option>
                {savingsGoals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.name} ({formatCurrency(goal.currentAmount, currency)} /{' '}
                    {formatCurrency(goal.targetAmount, currency)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={hasSecondarySelect ? 'sm:col-span-3' : 'sm:col-span-4'}>
            <label
              htmlFor="entry-amount"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Amount ({currency})
            </label>
            <input
              id="entry-amount"
              type="number"
              step="0.01"
              min="0"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="0.00"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </div>

          {savingsKind === 'deposit' && savingsGoals.length > 0 && (
            <div className="sm:col-span-12 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-700 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-300">
              <span>
                Savings Deposit sets aside cash from your business till into your savings goal. Available{' '}
                <strong>Money Left Over</strong>:{' '}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  availableMoneyLeftOver <= 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatCurrency(Math.max(0, availableMoneyLeftOver), currency)}
              </span>
            </div>
          )}

          {isSavingsWithdrawal && savingsGoals.length > 0 && (
            <div className="sm:col-span-12 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#1f302b] dark:bg-[#0d1412]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Where is this withdrawn savings money going?{' '}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </p>
                {selectedGoal && (
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    Saved in {selectedGoal.name}:{' '}
                    <strong className="text-teal-700 dark:text-emerald-400">
                      {formatCurrency(selectedGoalSaved, currency)}
                    </strong>
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setSavingsDestination('return_to_cash');
                    setFormError(null);
                  }}
                  aria-pressed={savingsDestination === 'return_to_cash'}
                  className={`rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                    savingsDestination === 'return_to_cash'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#111a18] dark:text-slate-300 dark:hover:bg-[#15211e]'
                  }`}
                >
                  <span className="block font-semibold">Return to Money Left Over</span>
                  <span className="mt-0.5 block text-[11px] opacity-80">
                    Deducts from the goal and adds +amount back into available business cash.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavingsDestination('spend_from_savings');
                    setFormError(null);
                  }}
                  aria-pressed={savingsDestination === 'spend_from_savings'}
                  className={`rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                    savingsDestination === 'spend_from_savings'
                      ? 'border-teal-700 bg-teal-50 text-teal-950 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#111a18] dark:text-slate-300 dark:hover:bg-[#15211e]'
                  }`}
                >
                  <span className="block font-semibold">Spend / Purchase Using Savings</span>
                  <span className="mt-0.5 block text-[11px] opacity-80">
                    Deducts only from the savings goal without changing Money Left Over.
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="sm:col-span-9">
            <label
              htmlFor="entry-description"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Description
            </label>
            <input
              id="entry-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                savingsKind === 'deposit'
                  ? 'e.g., Daily set-aside for Emergency Fund'
                  : isSavingsWithdrawal
                    ? savingsDestination === 'spend_from_savings'
                      ? 'e.g., Bought chest freezer from savings'
                      : 'e.g., Restock draw returned to store cash'
                    : flow === 'income'
                      ? 'e.g., Afternoon cooked food sales'
                      : isLoanPayment
                        ? 'e.g., Weekly installment payment'
                        : 'e.g., Cooking oil & rice sacks'
              }
              className={inputClassName}
            />
          </div>

          <div className="sm:col-span-3 flex items-end">
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Save Transaction</span>
            </button>
          </div>
        </form>

        {isLoanPayment && activeLoans.length === 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                You don&apos;t have any active loans with a remaining balance right now. Add an active loan first before recording a loan payment.
              </span>
            </span>
            <button
              type="button"
              onClick={onGoToLoans}
              className="font-semibold text-teal-800 hover:underline dark:text-emerald-400 whitespace-nowrap"
            >
              Go to My Loans
            </button>
          </div>
        )}

        {isSavingsTransfer && savingsGoals.length === 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                No active savings goals yet. Create a savings goal first instead of saving an unlinked transfer.
              </span>
            </span>
            <button
              type="button"
              onClick={onGoToSavings}
              className="font-semibold text-teal-800 hover:underline dark:text-emerald-400 whitespace-nowrap"
            >
              Go to Savings
            </button>
          </div>
        )}

        {formError && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-700 dark:text-red-400">
            {formError}
          </p>
        )}

        {lastAddedMessage && !formError && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/45 dark:text-emerald-200"
          >
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <span>{lastAddedMessage}</span>
            </span>
            <button
              type="button"
              onClick={onGoToDashboard}
              className="font-semibold text-teal-800 hover:underline dark:text-emerald-300 whitespace-nowrap"
            >
              See updated Dashboard
            </button>
          </div>
        )}
      </section>

      {/* Recent Transactions Immediately Visible */}
      <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#1f302b]">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Recent Transactions
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {entries.length} total
          </span>
        </div>

        {entries.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No transactions recorded yet. Use the form above to record your first sale or expense.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-slate-100 dark:divide-[#1a2824] md:hidden">
              {paginatedRecent.items.map((entry) => {
                const display = getEntryDisplayInfo(entry, categories, loans, savingsGoals);

                return (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span
                          className={`font-medium ${
                            display.isSavingsPurchase
                              ? 'text-teal-700 dark:text-emerald-300'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {display.categoryLabel}
                          {display.linkedLabel ? ` · ${display.linkedLabel}` : ''}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                          {formatCalendarDate(entry.dateLabel)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-200 break-words">
                        {entry.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                          display.isSavingsPurchase
                            ? 'text-teal-700 dark:text-emerald-300'
                            : display.flow === 'income'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {display.amountPrefix}
                        {formatCurrency(entry.amount, currency)}
                        {display.amountSuffix}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingEntry(entry)}
                        aria-label={`Edit entry '${entry.description}'`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-emerald-400 transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`Delete entry '${entry.description}'`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-400">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1a2824]">
                  {paginatedRecent.items.map((entry) => {
                    const display = getEntryDisplayInfo(entry, categories, loans, savingsGoals);

                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/80 dark:hover:bg-[#15211e]">
                        <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums">
                          {formatCalendarDate(entry.dateLabel)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap ${
                            display.isSavingsPurchase
                              ? 'text-teal-700 dark:text-emerald-300'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {display.categoryLabel}
                          {display.linkedLabel ? (
                            <span className="text-slate-400 dark:text-slate-500 font-normal">
                              {' '}
                              · {display.linkedLabel}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-sm text-slate-800 dark:text-slate-200">
                          {entry.description}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
                            display.isSavingsPurchase
                              ? 'text-teal-700 dark:text-emerald-300'
                              : display.flow === 'income'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {display.amountPrefix}
                          {formatCurrency(entry.amount, currency)}
                          {display.amountSuffix}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingEntry(entry)}
                              aria-label={`Edit entry '${entry.description}'`}
                              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-emerald-400 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEntry(entry.id)}
                              aria-label={`Delete entry '${entry.description}'`}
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
              currentPage={paginatedRecent.currentPage}
              totalPages={paginatedRecent.totalPages}
              totalItems={paginatedRecent.totalItems}
              startIndex={paginatedRecent.startIndex}
              endIndex={paginatedRecent.endIndex}
              onPageChange={setRecentPage}
              ariaLabel="Recent transactions pagination"
              testId="recent-transactions-pagination"
            />
          </>
        )}
      </section>

      <ManageCategoriesModal
        isOpen={manageCatsOpen}
        entries={entries}
        categories={categories}
        onClose={() => setManageCatsOpen(false)}
        onAddCategory={onAddCategory}
        onDeleteCategory={onDeleteCategory}
      />

      <EditEntryModal
        entry={editingEntry}
        currency={currency}
        categories={categories}
        entries={entries}
        loans={loans}
        savingsGoals={savingsGoals}
        onClose={() => setEditingEntry(null)}
        onSaveEntry={onUpdateEntry}
      />
    </div>
  );
}

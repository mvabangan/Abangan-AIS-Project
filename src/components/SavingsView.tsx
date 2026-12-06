import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  Calendar,
  CheckCircle2,
  Lock,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BudgetEntry,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  SavingsGoal,
} from '../types/advisor.ts';
import {
  DEFAULT_PAGE_SIZE,
  MAX_SAVINGS_GOALS,
  buildGoalBalancePreview,
  canCloseSavingsGoal,
  canDeleteSavingsGoal,
  formatCalendarDate,
  formatCurrency,
  getActiveSavingsGoals,
  getAvailableMoneyLeftOverForDeposit,
  getAvailableSavingsBalanceForGoal,
  getClosedSavingsGoals,
  getEntryDisplayInfo,
  getSavingsSummary,
  getTodayIsoDate,
  isSavingsCategory,
  paginateItems,
  validateTransactionLinks,
} from '../utils/finance.ts';
import { EditEntryModal } from './EditEntryModal.tsx';
import { PaginationControls } from './PaginationControls.tsx';

interface SavingsViewProps {
  currency: CurrencyCode;
  savingsGoals: SavingsGoal[];
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
  loans: LoanObligation[];
  onAddGoal: (goal: {
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate?: string;
  }) => { ok: boolean; error?: string };
  onUpdateGoal: (
    goalId: string,
    updates: {
      name: string;
      targetAmount: number;
      currentAmount: number;
      targetDate?: string;
    },
  ) => { ok: boolean; error?: string };
  onDeleteGoal: (goalId: string) => void;
  onCloseGoal: (goalId: string) => { ok: boolean; message?: string; error?: string };
  onAddEntry: (entry: Omit<BudgetEntry, 'id'>) => void;
  onUpdateEntry: (entry: BudgetEntry) => void;
  onDeleteEntry: (entryId: string) => void;
}

export function SavingsView({
  currency,
  savingsGoals,
  entries,
  categories,
  loans,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onCloseGoal,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
}: SavingsViewProps) {
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [deleteBlockedError, setDeleteBlockedError] = useState<{
    goalId: string;
    message: string;
  } | null>(null);

  // Goal Detail transfer state
  const [transferMode, setTransferMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [transferDate, setTransferDate] = useState(() => getTodayIsoDate());
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDescription, setTransferDescription] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [editingHistoryEntry, setEditingHistoryEntry] = useState<BudgetEntry | null>(
    null,
  );

  useEffect(() => {
    if (!deleteBlockedError) return;
    const goal = savingsGoals.find((g) => g.id === deleteBlockedError.goalId);
    if (!goal || (Number(goal.currentAmount) || 0) <= 0) {
      setDeleteBlockedError(null);
    }
  }, [savingsGoals, deleteBlockedError]);

  useEffect(() => {
    if (selectedGoalId && !savingsGoals.some((g) => g.id === selectedGoalId)) {
      setSelectedGoalId(null);
    }
  }, [savingsGoals, selectedGoalId]);

  const activeGoals = useMemo(
    () => getActiveSavingsGoals(savingsGoals),
    [savingsGoals],
  );
  const closedGoals = useMemo(
    () => getClosedSavingsGoals(savingsGoals),
    [savingsGoals],
  );
  const overall = getSavingsSummary(savingsGoals);
  const atGoalLimit = activeGoals.length >= MAX_SAVINGS_GOALS;

  const selectedGoal = useMemo(
    () =>
      selectedGoalId
        ? savingsGoals.find((g) => g.id === selectedGoalId) ?? null
        : null,
    [savingsGoals, selectedGoalId],
  );

  const selectedGoalHistory = useMemo(() => {
    if (!selectedGoal) return [];
    return entries
      .filter(
        (entry) =>
          entry.savingsGoalId === selectedGoal.id &&
          isSavingsCategory(entry.category, categories) !== null,
      )
      .sort((a, b) => (b.dateLabel ?? '').localeCompare(a.dateLabel ?? ''));
  }, [selectedGoal, entries, categories]);

  const paginatedHistory = useMemo(
    () => paginateItems(selectedGoalHistory, historyPage, DEFAULT_PAGE_SIZE),
    [selectedGoalHistory, historyPage],
  );

  useEffect(() => {
    if (historyPage !== paginatedHistory.currentPage) {
      setHistoryPage(paginatedHistory.currentPage);
    }
  }, [historyPage, paginatedHistory.currentPage]);

  const availableMoneyLeftOver = useMemo(
    () =>
      getAvailableMoneyLeftOverForDeposit(
        entries,
        loans,
        categories,
        transferDate || getTodayIsoDate(),
      ),
    [entries, loans, categories, transferDate],
  );

  const selectedGoalSaved = selectedGoal
    ? getAvailableSavingsBalanceForGoal(selectedGoal, entries, categories)
    : 0;

  const numericTransferAmount = Number(transferAmount);
  const transferPreview = selectedGoal
    ? buildGoalBalancePreview({
        mode: transferMode,
        amount:
          Number.isFinite(numericTransferAmount) && numericTransferAmount > 0
            ? numericTransferAmount
            : 0,
        availableMoneyLeftOver,
        currentGoalSaved: selectedGoalSaved,
        goalTarget: selectedGoal.targetAmount,
      })
    : null;

  const resetForm = () => {
    setName('');
    setTargetAmount('');
    setCurrentAmount('');
    setTargetDate('');
    setEditingGoalId(null);
    setFormError(null);
  };

  const resetTransferPanel = (nextMode: 'deposit' | 'withdraw' = 'deposit') => {
    setTransferMode(nextMode);
    setTransferDate(getTodayIsoDate());
    setTransferAmount('');
    setTransferDescription('');
    setTransferError(null);
    setTransferSuccess(null);
  };

  const handleOpenGoalDetail = (goalId: string) => {
    setSelectedGoalId(goalId);
    setHistoryPage(1);
    setDeleteBlockedError(null);
    setFeedbackMessage(null);
    resetTransferPanel('deposit');
  };

  const handleOpenCreate = () => {
    if (atGoalLimit) return;
    resetForm();
    setShowForm(true);
    setFeedbackMessage(null);
    setDeleteBlockedError(null);
  };

  const handleStartEdit = (goal: SavingsGoal) => {
    setEditingGoalId(goal.id);
    setName(goal.name);
    setTargetAmount(String(goal.targetAmount));
    setCurrentAmount(String(goal.currentAmount));
    setTargetDate(goal.targetDate ?? '');
    setFormError(null);
    setFeedbackMessage(null);
    setDeleteBlockedError(null);
    setShowForm(true);
  };

  const handleAttemptDeleteGoal = (goal: SavingsGoal) => {
    setFeedbackMessage(null);
    const check = canDeleteSavingsGoal(goal, currency);
    if (!check.allowed) {
      setDeleteBlockedError({
        goalId: goal.id,
        message:
          check.reason ??
          `Withdraw all remaining funds from "${goal.name}" first before deleting it.`,
      });
      return;
    }
    setDeleteBlockedError(null);
    onDeleteGoal(goal.id);
  };

  const handleAttemptCloseGoal = (goal: SavingsGoal) => {
    setDeleteBlockedError(null);
    setTransferError(null);
    const res = onCloseGoal(goal.id);
    if (!res.ok) {
      setTransferError(res.error ?? 'Could not close this savings goal.');
      return;
    }
    const msg =
      res.message ??
      `Closed "${goal.name}" and returned its balance to Money Left Over.`;
    setFeedbackMessage(msg);
    setTransferSuccess(msg);
  };

  const handleCancelForm = () => {
    resetForm();
    setShowForm(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const numericTarget = Number(targetAmount);
    const numericCurrent = currentAmount.trim() === '' ? 0 : Number(currentAmount);

    if (!trimmedName) {
      setFormError('Please enter a name for this savings goal.');
      return;
    }
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setFormError('Target amount must be greater than zero.');
      return;
    }
    if (!Number.isFinite(numericCurrent) || numericCurrent < 0) {
      setFormError('Current saved amount cannot be negative.');
      return;
    }

    const payload = {
      name: trimmedName,
      targetAmount: numericTarget,
      currentAmount: numericCurrent,
      targetDate: targetDate.trim() || undefined,
    };

    if (editingGoalId) {
      const res = onUpdateGoal(editingGoalId, payload);
      if (!res.ok) {
        setFormError(res.error ?? 'Could not update savings goal.');
        return;
      }
      setFeedbackMessage(`Updated "${trimmedName}".`);
    } else {
      const res = onAddGoal(payload);
      if (!res.ok) {
        setFormError(res.error ?? 'Could not create savings goal.');
        return;
      }
      setFeedbackMessage(`Added savings goal "${trimmedName}".`);
    }

    resetForm();
    setShowForm(false);
  };

  const handleTransferSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedGoal || selectedGoal.status === 'closed') return;

    const amount = Number(transferAmount);
    const effectiveDate = transferDate.trim() || getTodayIsoDate();

    if (!Number.isFinite(amount) || amount <= 0) {
      setTransferError('Please enter an amount greater than zero.');
      return;
    }

    const categoryId =
      transferMode === 'deposit' ? 'savings_deposit' : 'savings_withdrawal';

    const validation = validateTransactionLinks({
      categoryId,
      categories,
      loans,
      savingsGoals: activeGoals,
      selectedSavingsGoalId: selectedGoal.id,
      amount,
      entries,
      entryDate: effectiveDate,
      currency,
    });

    if (!validation.valid) {
      setTransferError(
        validation.error ??
          'Please check the available Money Left Over or goal saved balance.',
      );
      return;
    }

    const trimmedDesc =
      transferDescription.trim() ||
      (transferMode === 'deposit'
        ? `Deposit to ${selectedGoal.name}`
        : `Withdrawal from ${selectedGoal.name}`);

    onAddEntry({
      dateLabel: effectiveDate,
      category: categoryId,
      description: trimmedDesc,
      amount,
      savingsGoalId: selectedGoal.id,
      ...(transferMode === 'withdraw'
        ? { savingsDestination: 'return_to_cash' as const }
        : {}),
    });

    setTransferAmount('');
    setTransferDescription('');
    setTransferError(null);
    setHistoryPage(1);
    setTransferSuccess(
      transferMode === 'deposit'
        ? `Deposited ${formatCurrency(amount, currency)} into "${selectedGoal.name}" (deducted from Money Left Over).`
        : `Withdrew ${formatCurrency(amount, currency)} from "${selectedGoal.name}" and returned it to Money Left Over.`,
    );
  };

  const inputClassName =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20';

  const renderEditFormCard = () => {
    if (!showForm && editingGoalId === null) return null;
    return (
      <section
        aria-label={editingGoalId ? 'Edit savings goal' : 'Create savings goal'}
        className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[#1f302b]">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            {editingGoalId ? 'Edit Savings Goal' : 'Add a Savings Goal'}
          </h3>
          <button
            type="button"
            onClick={handleCancelForm}
            aria-label="Close savings goal form"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1a2925] dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label
              htmlFor="goal-name"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Goal Name
            </label>
            <input
              id="goal-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g., Emergency Fund, New Equipment, Vacation"
              className={inputClassName}
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="goal-target"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Target ({currency})
            </label>
            <input
              id="goal-target"
              type="number"
              step="0.01"
              min="0"
              value={targetAmount}
              onChange={(e) => {
                setTargetAmount(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="10000"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="goal-current"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Current Saved ({currency})
            </label>
            <input
              id="goal-current"
              type="number"
              step="0.01"
              min="0"
              value={currentAmount}
              onChange={(e) => {
                setCurrentAmount(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="0"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="goal-target-date"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Target Date (Optional)
            </label>
            <input
              id="goal-target-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className={inputClassName}
            />
          </div>

          {formError && (
            <p role="alert" className="sm:col-span-12 text-xs font-medium text-red-700 dark:text-red-400">
              {formError}
            </p>
          )}

          <div className="sm:col-span-12 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCancelForm}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
            >
              {editingGoalId ? 'Save Goal Changes' : 'Save Savings Goal'}
            </button>
          </div>
        </form>
      </section>
    );
  };

  // Dedicated Goal Detail View
  if (selectedGoal) {
    const target = Math.max(0, Number(selectedGoal.targetAmount) || 0);
    const saved = Math.max(0, Number(selectedGoal.currentAmount) || 0);
    const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    const remaining = Math.max(0, target - saved);
    const isClosed = selectedGoal.status === 'closed';
    const isComplete = !isClosed && target > 0 && saved >= target;
    const showCloseButton = canCloseSavingsGoal(selectedGoal);

    return (
      <div className="space-y-6" data-testid="savings-goal-detail-view">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedGoalId(null);
              setDeleteBlockedError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to All Goals</span>
          </button>

          {showCloseButton && (
            <button
              type="button"
              data-testid="close-goal-detail-btn"
              onClick={() => handleAttemptCloseGoal(selectedGoal)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Close Goal</span>
            </button>
          )}
        </div>

        {/* Goal Summary Header Card */}
        <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
                  {selectedGoal.name}
                </h2>
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                    isClosed
                      ? 'border-slate-300 bg-slate-100 text-slate-700 dark:border-[#243833] dark:bg-[#16221f] dark:text-slate-300'
                      : isComplete
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'border-teal-200 bg-teal-50 text-teal-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                  }`}
                >
                  {isClosed ? 'Closed' : isComplete ? 'Goal Reached' : 'Active'}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                {selectedGoal.targetDate ? (
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                    <span>Target Date: {formatCalendarDate(selectedGoal.targetDate)}</span>
                  </span>
                ) : (
                  <span>No target date set</span>
                )}
                {isClosed && selectedGoal.closedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Closed on {formatCalendarDate(selectedGoal.closedAt)}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {selectedGoalHistory.length}{' '}
                  {selectedGoalHistory.length === 1 ? 'transfer' : 'transfers'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {!isClosed && (
                <button
                  type="button"
                  onClick={() => handleStartEdit(selectedGoal)}
                  aria-label={`Edit savings goal '${selectedGoal.name}'`}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-emerald-400 transition-colors"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleAttemptDeleteGoal(selectedGoal)}
                aria-label={`Delete savings goal '${selectedGoal.name}'`}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-red-400 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f302b] dark:bg-[#0d1412]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Saved in Goal</p>
              <p className="mt-1 font-mono text-base font-semibold text-teal-800 dark:text-emerald-400 tabular-nums">
                {formatCurrency(saved, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f302b] dark:bg-[#0d1412]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Target Amount</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrency(target, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f302b] dark:bg-[#0d1412]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isClosed ? 'Goal Status' : isComplete ? 'Remaining' : 'Left to Goal'}
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {isClosed ? 'Returned' : formatCurrency(remaining, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f302b] dark:bg-[#0d1412]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Available Money Left Over
              </p>
              <p
                className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                  availableMoneyLeftOver <= 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatCurrency(availableMoneyLeftOver, currency)}
              </p>
            </div>
          </div>

          {!isClosed && (
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Goal Progress
                </span>
                <span className="font-mono font-semibold text-teal-800 dark:text-emerald-400 tabular-nums">
                  {pct}%
                </span>
              </div>
              <div
                className="h-3 w-full overflow-hidden rounded bg-slate-100 dark:bg-[#1b2b27]"
                role="progressbar"
                aria-label={`${selectedGoal.name} savings progress`}
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full rounded transition-all ${
                    isComplete
                      ? 'bg-emerald-600 dark:bg-emerald-400'
                      : 'bg-teal-700 dark:bg-emerald-500'
                  }`}
                />
              </div>
            </div>
          )}

          {showCloseButton && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/45 dark:text-emerald-100">
              <span>
                You reached your target! Click <strong>Close Goal</strong> to return{' '}
                <strong className="font-mono tabular-nums">
                  {formatCurrency(saved, currency)}
                </strong>{' '}
                back to Money Left Over and mark this goal closed.
              </span>
              <button
                type="button"
                onClick={() => handleAttemptCloseGoal(selectedGoal)}
                className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
              >
                Close Goal
              </button>
            </div>
          )}

          {deleteBlockedError?.goalId === selectedGoal.id && (
            <div
              role="alert"
              className="mt-4 flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/45 dark:text-red-200"
            >
              <span className="flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700 dark:text-red-400" />
                <span>{deleteBlockedError.message}</span>
              </span>
              <button
                type="button"
                onClick={() => setDeleteBlockedError(null)}
                aria-label="Dismiss delete blocked notice"
                className="rounded p-0.5 text-red-600 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/40 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>

        {renderEditFormCard()}

        {/* Deposit / Withdraw Transfer Panel for Active Goals */}
        {isClosed ? (
          <section className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-5 text-xs text-slate-600 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Lock className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>This goal is closed</span>
            </div>
            <p className="mt-1 leading-relaxed">
              Its saved balance was returned to Money Left Over. You can review all past transfers below or delete this closed goal if you no longer need it.
            </p>
          </section>
        ) : (
          <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Transfer Funds
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {transferMode === 'deposit'
                    ? 'Move cash from Money Left Over into this savings goal.'
                    : 'Withdraw cash from this savings goal back into Money Left Over.'}
                </p>
              </div>

              <div
                role="group"
                aria-label="Savings transfer type"
                className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-[#243833] dark:bg-[#0d1412]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setTransferMode('deposit');
                    setTransferError(null);
                    setTransferSuccess(null);
                  }}
                  aria-pressed={transferMode === 'deposit'}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    transferMode === 'deposit'
                      ? 'bg-white text-teal-800 shadow-xs dark:bg-[#15211e] dark:text-emerald-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" />
                  <span>Deposit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTransferMode('withdraw');
                    setTransferError(null);
                    setTransferSuccess(null);
                  }}
                  aria-pressed={transferMode === 'withdraw'}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    transferMode === 'withdraw'
                      ? 'bg-white text-emerald-800 shadow-xs dark:bg-[#15211e] dark:text-emerald-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <ArrowDownCircle className="h-3.5 w-3.5" />
                  <span>Withdraw</span>
                </button>
              </div>
            </div>

            {/* Live Before & After Balance Preview */}
            {transferPreview && (
              <div
                data-testid="goal-balance-preview"
                className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2 dark:border-[#1f302b] dark:bg-[#0d1412]"
              >
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Money Left Over
                  </p>
                  <div className="flex flex-wrap items-baseline gap-2 font-mono text-xs tabular-nums">
                    <span className="text-slate-600 dark:text-slate-300">
                      Before:{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {formatCurrency(transferPreview.moneyLeftOverBefore, currency)}
                      </strong>
                    </span>
                    <span className="text-slate-400" aria-hidden="true">
                      →
                    </span>
                    <span
                      className={`font-semibold ${
                        transferMode === 'deposit' && transferPreview.exceedsAvailable
                          ? 'text-red-700 dark:text-red-400'
                          : transferMode === 'withdraw' &&
                              transferPreview.transferAmount > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      After: {formatCurrency(transferPreview.moneyLeftOverAfter, currency)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {selectedGoal.name} Balance
                  </p>
                  <div className="flex flex-wrap items-baseline gap-2 font-mono text-xs tabular-nums">
                    <span className="text-slate-600 dark:text-slate-300">
                      Before:{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {formatCurrency(transferPreview.goalSavedBefore, currency)}
                      </strong>
                    </span>
                    <span className="text-slate-400" aria-hidden="true">
                      →
                    </span>
                    <span
                      className={`font-semibold ${
                        transferMode === 'withdraw' && transferPreview.exceedsAvailable
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-teal-700 dark:text-emerald-400'
                      }`}
                    >
                      After: {formatCurrency(transferPreview.goalSavedAfter, currency)}{' '}
                      <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        ({transferPreview.goalPercentAfter}%)
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            )}

            <form
              onSubmit={handleTransferSubmit}
              className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <label
                  htmlFor="goal-transfer-date"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Date
                </label>
                <input
                  id="goal-transfer-date"
                  type="date"
                  value={transferDate}
                  onChange={(e) => {
                    setTransferDate(e.target.value);
                    if (transferError) setTransferError(null);
                  }}
                  className={inputClassName}
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="goal-transfer-amount"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Amount ({currency})
                </label>
                <input
                  id="goal-transfer-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={transferAmount}
                  onChange={(e) => {
                    setTransferAmount(e.target.value);
                    if (transferError) setTransferError(null);
                    if (transferSuccess) setTransferSuccess(null);
                  }}
                  placeholder="0.00"
                  className={`${inputClassName} font-mono tabular-nums`}
                />
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor="goal-transfer-description"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Note (Optional)
                </label>
                <input
                  id="goal-transfer-description"
                  type="text"
                  value={transferDescription}
                  onChange={(e) => setTransferDescription(e.target.value)}
                  placeholder={
                    transferMode === 'deposit'
                      ? `Deposit to ${selectedGoal.name}`
                      : `Withdrawal from ${selectedGoal.name}`
                  }
                  className={inputClassName}
                />
              </div>

              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap"
                >
                  <span>
                    {transferMode === 'deposit' ? 'Confirm Deposit' : 'Confirm Withdrawal'}
                  </span>
                </button>
              </div>
            </form>

            {transferError && (
              <p
                role="alert"
                className="mt-3 text-xs font-medium text-red-700 dark:text-red-400"
              >
                {transferError}
              </p>
            )}

            {transferSuccess && !transferError && (
              <div
                role="status"
                className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/45 dark:text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span>{transferSuccess}</span>
              </div>
            )}
          </section>
        )}

        {/* Goal Transfer History */}
        <section
          aria-label="Goal transaction history"
          className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#1f302b]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {selectedGoal.name} History
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedGoalHistory.length}{' '}
              {selectedGoalHistory.length === 1 ? 'transfer' : 'transfers'}
            </span>
          </div>

          {selectedGoalHistory.length === 0 ? (
            <div className="px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No transfers recorded for this goal yet. Use the form above to deposit or withdraw.
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100 dark:divide-[#1a2824]">
                {paginatedHistory.items.map((entry) => {
                  const display = getEntryDisplayInfo(
                    entry,
                    categories,
                    loans,
                    savingsGoals,
                  );
                  const kind = isSavingsCategory(entry.category, categories);
                  const isDeposit = kind === 'deposit';

                  return (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                              isDeposit
                                ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                          >
                            {display.categoryLabel}
                          </span>
                          <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                            {formatCalendarDate(entry.dateLabel)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-800 dark:text-slate-200 break-words">
                          {entry.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                            display.isSavingsPurchase
                              ? 'text-teal-700 dark:text-emerald-300'
                              : isDeposit
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isDeposit ? '+' : '-'}
                          {formatCurrency(entry.amount, currency)}
                        </span>
                        {!isClosed && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingHistoryEntry(entry)}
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
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <PaginationControls
                currentPage={paginatedHistory.currentPage}
                totalPages={paginatedHistory.totalPages}
                totalItems={paginatedHistory.totalItems}
                startIndex={paginatedHistory.startIndex}
                endIndex={paginatedHistory.endIndex}
                onPageChange={setHistoryPage}
                ariaLabel="Goal transaction history pagination"
                testId="goal-history-pagination"
              />
            </>
          )}
        </section>

        <EditEntryModal
          entry={editingHistoryEntry}
          currency={currency}
          categories={categories}
          entries={entries}
          loans={loans}
          savingsGoals={savingsGoals}
          onClose={() => setEditingHistoryEntry(null)}
          onSaveEntry={onUpdateEntry}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Overall Savings Summary Card */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-400">
              <PiggyBank className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                Overall Savings Progress
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Click any goal card to deposit, withdraw, or review transfers across up to{' '}
                {MAX_SAVINGS_GOALS} active goals.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={atGoalLimit}
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Savings Goal</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#1f302b] dark:bg-[#0d1412]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Saved</p>
            <p className="mt-1 font-mono text-xl font-semibold text-teal-800 dark:text-emerald-400 tabular-nums">
              {formatCurrency(overall.totalSaved, currency)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#1f302b] dark:bg-[#0d1412]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Target</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatCurrency(overall.totalTarget, currency)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#1f302b] dark:bg-[#0d1412]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Active Goals</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {overall.goalCount} / {overall.maxGoals}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Combined Progress
            </span>
            <span className="font-mono font-semibold text-teal-800 dark:text-emerald-400 tabular-nums">
              {overall.percentComplete}%
            </span>
          </div>
          <div
            className="h-3 w-full overflow-hidden rounded bg-slate-100 dark:bg-[#1b2b27]"
            role="progressbar"
            aria-label="Overall savings progress"
            aria-valuenow={overall.percentComplete}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              style={{ width: `${overall.percentComplete}%` }}
              className="h-full rounded bg-teal-700 transition-all dark:bg-emerald-500"
            />
          </div>
        </div>

        {atGoalLimit && (
          <p className="mt-3 text-xs font-medium text-amber-800 dark:text-amber-400">
            Maximum of {MAX_SAVINGS_GOALS} active savings goals reached. Close, edit, or remove an existing goal to create another.
          </p>
        )}

        {feedbackMessage && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/45 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>{feedbackMessage}</span>
          </div>
        )}
      </section>

      {renderEditFormCard()}

      {/* Active Savings Goal Cards List */}
      {activeGoals.length === 0 ? (
        <section className="rounded-xl border border-slate-200/90 bg-white px-6 py-12 text-center dark:border-[#1f302b] dark:bg-[#111a18]">
          <Target className="mx-auto h-8 w-8 text-teal-700/70 dark:text-emerald-400/70" />
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {closedGoals.length > 0
              ? 'No active savings goals right now'
              : 'No savings goals added yet'}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Create goals like an Emergency Fund, New Equipment, or Vacation, then click a goal to deposit or withdraw anytime.
          </p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>
              {closedGoals.length > 0
                ? 'Create New Savings Goal'
                : 'Create First Savings Goal'}
            </span>
          </button>
        </section>
      ) : (
        <section
          aria-label="Individual savings goals"
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          {activeGoals.map((goal) => {
            const target = Math.max(0, Number(goal.targetAmount) || 0);
            const saved = Math.max(0, Number(goal.currentAmount) || 0);
            const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
            const remaining = Math.max(0, target - saved);
            const isComplete = target > 0 && saved >= target;
            const showCloseButton = canCloseSavingsGoal(goal);
            const linkedTransfersCount = entries.filter(
              (entry) =>
                entry.savingsGoalId === goal.id &&
                isSavingsCategory(entry.category, categories) !== null,
            ).length;

            return (
              <article
                key={goal.id}
                data-testid={`savings-goal-card-${goal.id}`}
                onClick={() => handleOpenGoalDetail(goal.id)}
                className="flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs transition-colors hover:border-teal-600/60 hover:bg-slate-50/40 dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none dark:hover:border-emerald-500/60 dark:hover:bg-[#15211e]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenGoalDetail(goal.id);
                          }}
                          className="max-w-full truncate text-left hover:text-teal-700 hover:underline dark:hover:text-emerald-400"
                        >
                          {goal.name}
                        </button>
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        {goal.targetDate ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                            <span>Target: {formatCalendarDate(goal.targetDate)}</span>
                          </span>
                        ) : (
                          <span>No target date</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {linkedTransfersCount}{' '}
                          {linkedTransfersCount === 1 ? 'transfer' : 'transfers'}
                        </span>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleStartEdit(goal)}
                        aria-label={`Edit savings goal '${goal.name}'`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-emerald-400 transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAttemptDeleteGoal(goal)}
                        aria-label={`Delete savings goal '${goal.name}'`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(saved, currency)}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          of {formatCurrency(target, currency)}
                        </span>
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          isComplete
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-teal-700 dark:text-emerald-400'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>

                    <div
                      className="h-2.5 w-full overflow-hidden rounded bg-slate-100 dark:bg-[#1b2b27]"
                      role="progressbar"
                      aria-label={`${goal.name} savings progress`}
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded transition-all ${
                          isComplete
                            ? 'bg-emerald-600 dark:bg-emerald-400'
                            : 'bg-teal-700 dark:bg-emerald-500'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                {deleteBlockedError?.goalId === goal.id && (
                  <div
                    role="alert"
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/45 dark:text-red-200"
                  >
                    <span className="flex items-start gap-2 leading-relaxed">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700 dark:text-red-400" />
                      <span>{deleteBlockedError.message}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteBlockedError(null)}
                      aria-label="Dismiss delete blocked notice"
                      className="rounded p-0.5 text-red-600 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/40 shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div
                  className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-[#1c2b27]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span
                    className={`font-medium font-mono tabular-nums ${
                      isComplete
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isComplete
                      ? 'Goal reached'
                      : `${formatCurrency(remaining, currency)} left to reach goal`}
                  </span>

                  <div className="flex items-center gap-2">
                    {showCloseButton && (
                      <button
                        type="button"
                        onClick={() => handleAttemptCloseGoal(goal)}
                        className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap"
                      >
                        Close Goal
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenGoalDetail(goal.id)}
                      className="font-semibold text-teal-700 hover:underline dark:text-emerald-400 whitespace-nowrap"
                    >
                      Deposit / Withdraw
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Closed Goals History Section */}
      {closedGoals.length > 0 && (
        <section
          aria-label="Closed savings goals"
          className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[#1f302b]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Closed Goals
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {closedGoals.length}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {closedGoals.map((goal) => {
              const target = Math.max(0, Number(goal.targetAmount) || 0);
              const linkedTransfersCount = entries.filter(
                (entry) =>
                  entry.savingsGoalId === goal.id &&
                  isSavingsCategory(entry.category, categories) !== null,
              ).length;

              return (
                <article
                  key={goal.id}
                  data-testid={`closed-savings-goal-card-${goal.id}`}
                  onClick={() => handleOpenGoalDetail(goal.id)}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 hover:border-teal-600/50 dark:border-[#1f302b] dark:bg-[#0d1412] dark:hover:border-emerald-500/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenGoalDetail(goal.id);
                        }}
                        className="font-semibold text-sm text-slate-900 hover:text-teal-700 hover:underline dark:text-slate-100 dark:hover:text-emerald-400 truncate text-left"
                      >
                        {goal.name}
                      </button>
                      <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300">
                        Closed
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Target {formatCurrency(target, currency)} · {linkedTransfersCount}{' '}
                      {linkedTransfersCount === 1 ? 'transfer' : 'transfers'}
                      {goal.closedAt ? ` · Closed ${formatCalendarDate(goal.closedAt)}` : ''}
                    </p>
                  </div>

                  <div
                    className="flex items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenGoalDetail(goal.id)}
                      className="text-xs font-semibold text-teal-700 hover:underline dark:text-emerald-400 whitespace-nowrap"
                    >
                      History
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAttemptDeleteGoal(goal)}
                      aria-label={`Delete savings goal '${goal.name}'`}
                      className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-red-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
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
  SavingsGoal,
} from '../types/advisor.ts';
import {
  MAX_SAVINGS_GOALS,
  canDeleteSavingsGoal,
  formatCalendarDate,
  formatCurrency,
  getSavingsSummary,
  isSavingsCategory,
} from '../utils/finance.ts';

interface SavingsViewProps {
  currency: CurrencyCode;
  savingsGoals: SavingsGoal[];
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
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
  onGoToAddEntry: () => void;
}

export function SavingsView({
  currency,
  savingsGoals,
  entries,
  categories,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onGoToAddEntry,
}: SavingsViewProps) {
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

  useEffect(() => {
    if (!deleteBlockedError) return;
    const goal = savingsGoals.find((g) => g.id === deleteBlockedError.goalId);
    if (!goal || (Number(goal.currentAmount) || 0) <= 0) {
      setDeleteBlockedError(null);
    }
  }, [savingsGoals, deleteBlockedError]);

  const overall = getSavingsSummary(savingsGoals);
  const atGoalLimit = savingsGoals.length >= MAX_SAVINGS_GOALS;

  const resetForm = () => {
    setName('');
    setTargetAmount('');
    setCurrentAmount('');
    setTargetDate('');
    setEditingGoalId(null);
    setFormError(null);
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

  const inputClassName =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20';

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
                Track store buffers, equipment upgrades, and personal reserves across up to{' '}
                {MAX_SAVINGS_GOALS} goals.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {savingsGoals.length > 0 && (
              <button
                type="button"
                onClick={onGoToAddEntry}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Deposit / Withdraw</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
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
            Maximum of {MAX_SAVINGS_GOALS} savings goals reached. Edit or remove an existing goal to create another.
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

      {/* Create / Edit Goal Form */}
      {(showForm || editingGoalId !== null) && (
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
      )}

      {/* Savings Goal Cards List */}
      {savingsGoals.length === 0 ? (
        <section className="rounded-xl border border-slate-200/90 bg-white px-6 py-12 text-center dark:border-[#1f302b] dark:bg-[#111a18]">
          <Target className="mx-auto h-8 w-8 text-teal-700/70 dark:text-emerald-400/70" />
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            No savings goals added yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Create goals like an Emergency Fund, New Equipment, or Vacation, then deposit or withdraw anytime from Record Transaction or Chat with Zard.
          </p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create First Savings Goal</span>
          </button>
        </section>
      ) : (
        <section
          aria-label="Individual savings goals"
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          {savingsGoals.map((goal) => {
            const target = Math.max(0, Number(goal.targetAmount) || 0);
            const saved = Math.max(0, Number(goal.currentAmount) || 0);
            const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
            const remaining = Math.max(0, target - saved);
            const isComplete = target > 0 && saved >= target;
            const linkedTransfersCount = entries.filter(
              (entry) =>
                entry.savingsGoalId === goal.id &&
                isSavingsCategory(entry.category, categories) !== null,
            ).length;

            return (
              <article
                key={goal.id}
                data-testid={`savings-goal-card-${goal.id}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                        {goal.name}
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

                    <div className="flex items-center gap-1 shrink-0">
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

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-[#1c2b27]">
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
                  <button
                    type="button"
                    onClick={onGoToAddEntry}
                    className="font-semibold text-teal-700 hover:underline dark:text-emerald-400 whitespace-nowrap"
                  >
                    Log transfer
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BellRing,
  CalendarDays,
  Check,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BudgetEntry,
  CalendarReminder,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  ReminderEndCondition,
  ReminderOccurrence,
  ReminderRecurrence,
  SavingsGoal,
} from '../types/advisor.ts';
import {
  expandReminderOccurrences,
  formatCalendarDate,
  formatCurrency,
  formatRecurrenceLabel,
  getDayBreakdown,
  getEntryDisplayInfo,
  getTodayIsoDate,
  normalizeMonthlyDays,
} from '../utils/finance.ts';

export type ReminderSaveInput = {
  id?: string;
  title: string;
  amount?: number;
  categoryId?: string;
  note?: string;
  startDate: string;
  leadDays: 0 | 1 | 3 | 7;
  recurrence: ReminderRecurrence;
  monthlyDays?: number[];
  endCondition: ReminderEndCondition;
  endDate?: string;
  maxOccurrences?: number;
};

interface DayDetailsModalProps {
  isOpen: boolean;
  dateIso: string;
  currency: CurrencyCode;
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
  loans?: LoanObligation[];
  savingsGoals?: SavingsGoal[];
  dailyNotes: Record<string, string>;
  reminders?: CalendarReminder[];
  initialShowReminderForm?: boolean;
  onSaveReminder?: (input: ReminderSaveInput) => void;
  onToggleReminderPaid?: (reminderId: string, occurrenceDate: string) => void;
  onDeleteReminder?: (
    reminderId: string,
    scope: 'single' | 'series',
    occurrenceDate?: string,
  ) => void;
  onLogReminderAsExpense?: (occurrence: ReminderOccurrence) => void;
  onClose: () => void;
}

function parseDaysCsv(raw: string): number[] {
  const parts = raw
    .split(/[\s,&]+/)
    .map((part) => Number(part.replace(/[^0-9]/g, '')))
    .filter((num) => Number.isFinite(num) && num >= 1 && num <= 31);
  return normalizeMonthlyDays(parts);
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
  reminders = [],
  initialShowReminderForm = false,
  onSaveReminder,
  onToggleReminderPaid,
  onDeleteReminder,
  onLogReminderAsExpense,
  onClose,
}: DayDetailsModalProps) {
  const todayIso = getTodayIsoDate();

  const [showForm, setShowForm] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('operating');
  const [noteInput, setNoteInput] = useState('');
  const [startDate, setStartDate] = useState(dateIso);
  const [leadDays, setLeadDays] = useState<0 | 1 | 3 | 7>(1);
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>('none');
  const [monthlyDaysText, setMonthlyDaysText] = useState('15, 30');
  const [monthlyDaysCustom, setMonthlyDaysCustom] = useState(false);
  const [endCondition, setEndCondition] = useState<ReminderEndCondition>('never');
  const [endDate, setEndDate] = useState('');
  const [maxOccurrences, setMaxOccurrences] = useState('6');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetFormToDate = (targetDate: string) => {
    setEditingReminderId(null);
    setTitle('');
    setAmountInput('');
    setCategoryId('operating');
    setNoteInput('');
    setStartDate(targetDate);
    setLeadDays(1);
    setRecurrence('none');
    const dayOfMonth = Number(targetDate.split('-')[2]) || 15;
    setMonthlyDaysText(`${dayOfMonth === 15 ? '15, 30' : `${dayOfMonth}`}`);
    setMonthlyDaysCustom(false);
    setEndCondition('never');
    setEndDate('');
    setMaxOccurrences('6');
    setFormError(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    resetFormToDate(dateIso);
    setConfirmDeleteId(null);
    setShowForm(Boolean(initialShowReminderForm));
  }, [isOpen, dateIso, initialShowReminderForm]);

  const dayReminders = useMemo(
    () => expandReminderOccurrences(reminders, dateIso, dateIso, todayIso),
    [reminders, dateIso, todayIso],
  );

  const selectableCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.flow === 'expense' && c.id !== 'savings_deposit' && c.id !== 'savings_spend',
      ),
    [categories],
  );

  if (!isOpen) return null;

  const breakdown = getDayBreakdown(dateIso, entries, categories, dailyNotes);

  const handleStartEditReminder = (rem: CalendarReminder) => {
    setEditingReminderId(rem.id);
    setTitle(rem.title);
    setAmountInput(rem.amount !== undefined && rem.amount > 0 ? String(rem.amount) : '');
    setCategoryId(rem.categoryId ?? 'operating');
    setNoteInput(rem.note ?? '');
    setStartDate(rem.startDate);
    setLeadDays(rem.leadDays);
    setRecurrence(rem.recurrence);
    const days = normalizeMonthlyDays(rem.monthlyDays);
    setMonthlyDaysText(days.length > 0 ? days.join(', ') : '15, 30');
    setMonthlyDaysCustom(true);
    setEndCondition(rem.endCondition);
    setEndDate(rem.endDate ?? '');
    setMaxOccurrences(String(rem.maxOccurrences ?? 6));
    setFormError(null);
    setShowForm(true);
    setConfirmDeleteId(null);
  };

  const handleSubmitReminder = (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveReminder) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Please enter a title for this reminder or bill.');
      return;
    }
    if (!startDate.trim()) {
      setFormError('Please pick a start date.');
      return;
    }

    let parsedAmount: number | undefined;
    if (amountInput.trim() !== '') {
      const num = Number(amountInput);
      if (!Number.isFinite(num) || num <= 0) {
        setFormError('Amount must be greater than 0, or leave blank if optional.');
        return;
      }
      parsedAmount = num;
    }

    let parsedMonthlyDays: number[] | undefined;
    if (recurrence === 'monthly_days') {
      parsedMonthlyDays = parseDaysCsv(monthlyDaysText);
      if (parsedMonthlyDays.length === 0) {
        setFormError('Enter at least one day of the month between 1 and 31 (e.g., 15, 30).');
        return;
      }
    }

    let parsedMaxOccurrences: number | undefined;
    if (recurrence !== 'none' && endCondition === 'after_count') {
      const count = Math.floor(Number(maxOccurrences));
      if (!Number.isFinite(count) || count < 1) {
        setFormError('Please enter at least 1 occurrence for the repeat limit.');
        return;
      }
      parsedMaxOccurrences = count;
    }

    if (recurrence !== 'none' && endCondition === 'on_date') {
      if (!endDate.trim() || endDate < startDate) {
        setFormError('End date must be on or after the start date.');
        return;
      }
    }

    onSaveReminder({
      ...(editingReminderId ? { id: editingReminderId } : {}),
      title: trimmedTitle,
      amount: parsedAmount,
      categoryId: categoryId || 'operating',
      note: noteInput.trim() || undefined,
      startDate,
      leadDays,
      recurrence,
      ...(recurrence === 'monthly_days' ? { monthlyDays: parsedMonthlyDays } : {}),
      endCondition: recurrence === 'none' ? 'never' : endCondition,
      ...(recurrence !== 'none' && endCondition === 'on_date' ? { endDate } : {}),
      ...(recurrence !== 'none' && endCondition === 'after_count'
        ? { maxOccurrences: parsedMaxOccurrences }
        : {}),
    });

    resetFormToDate(dateIso);
    setShowForm(false);
    if (initialShowReminderForm) {
      onClose();
    }
  };

  const inputClassName =
    'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-details-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1f302b] dark:bg-[#111a18]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f302b]">
          <div className="flex items-center gap-2.5">
            {showForm ? (
              <BellRing className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            ) : (
              <CalendarDays className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
            )}
            <div>
              <h2
                id="day-details-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
              >
                {showForm
                  ? `${editingReminderId ? 'Edit Reminder or Bill' : 'Add Reminder or Bill'} · ${formatCalendarDate(dateIso)}`
                  : `Day Details · ${formatCalendarDate(dateIso)}`}
              </h2>
              {!showForm && (
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {breakdown.entries.length}{' '}
                  {breakdown.entries.length === 1 ? 'transaction' : 'transactions'} ·{' '}
                  {dayReminders.length}{' '}
                  {dayReminders.length === 1 ? 'reminder' : 'reminders'}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={showForm ? 'Close reminder form' : 'Close day details'}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#16221f] dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {showForm && onSaveReminder ? (
            <form
              onSubmit={handleSubmitReminder}
              className="space-y-4"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {editingReminderId
                  ? 'Update this recurring or one-time bill reminder.'
                  : 'Schedule a bill, rent, delivery, or task reminder on your store calendar.'}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="rem-title"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Reminder Title
                    </label>
                    <input
                      id="rem-title"
                      type="text"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="e.g., Pay Electricity Bill, Shop Rent"
                      className={inputClassName}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="rem-amount"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Amount (Optional)
                    </label>
                    <input
                      id="rem-amount"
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

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="rem-category"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Category
                    </label>
                    <select
                      id="rem-category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className={inputClassName}
                    >
                      {selectableCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="rem-start-date"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Start / Due Date
                    </label>
                    <input
                      id="rem-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        setStartDate(nextDate);
                        if (!editingReminderId && !monthlyDaysCustom && nextDate) {
                          const dayOfMonth = Number(nextDate.split('-')[2]);
                          if (Number.isFinite(dayOfMonth) && dayOfMonth >= 1) {
                            setMonthlyDaysText(dayOfMonth === 15 ? '15, 30' : `${dayOfMonth}`);
                          }
                        }
                      }}
                      className={inputClassName}
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="rem-lead"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Alert Before Due
                    </label>
                    <select
                      id="rem-lead"
                      value={String(leadDays)}
                      onChange={(e) =>
                        setLeadDays(Number(e.target.value) as 0 | 1 | 3 | 7)
                      }
                      className={inputClassName}
                    >
                      <option value="0">On due date</option>
                      <option value="1">1 day before</option>
                      <option value="3">3 days before</option>
                      <option value="7">7 days before</option>
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="rem-recurrence"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Repeat
                    </label>
                    <select
                      id="rem-recurrence"
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value as ReminderRecurrence)}
                      className={inputClassName}
                    >
                      <option value="none">Does not repeat</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly (same day)</option>
                      <option value="monthly_days">Specific days each month</option>
                    </select>
                  </div>

                  {recurrence === 'monthly_days' && (
                    <div className="sm:col-span-12 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="rem-monthly-days"
                          className="text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        >
                          Days of Month (comma-separated, e.g., 15, 30)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setMonthlyDaysText('15, 30');
                            setMonthlyDaysCustom(true);
                          }}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27]"
                        >
                          15th & 30th preset
                        </button>
                      </div>
                      <input
                        id="rem-monthly-days"
                        type="text"
                        value={monthlyDaysText}
                        onChange={(e) => {
                          setMonthlyDaysText(e.target.value);
                          setMonthlyDaysCustom(true);
                          if (formError) setFormError(null);
                        }}
                        placeholder="15, 30"
                        className={`${inputClassName} font-mono`}
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Short months like February automatically clamp day 30/31 to the last day of the month.
                      </p>
                    </div>
                  )}

                  {recurrence !== 'none' && (
                    <>
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="rem-end-cond"
                          className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                        >
                          Ends
                        </label>
                        <select
                          id="rem-end-cond"
                          value={endCondition}
                          onChange={(e) =>
                            setEndCondition(e.target.value as ReminderEndCondition)
                          }
                          className={inputClassName}
                        >
                          <option value="never">Never</option>
                          <option value="on_date">On a specific date</option>
                          <option value="after_count">After number of occurrences</option>
                        </select>
                      </div>

                      {endCondition === 'on_date' && (
                        <div className="sm:col-span-6">
                          <label
                            htmlFor="rem-end-date"
                            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                          >
                            End Date
                          </label>
                          <input
                            id="rem-end-date"
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className={inputClassName}
                          />
                        </div>
                      )}

                      {endCondition === 'after_count' && (
                        <div className="sm:col-span-6">
                          <label
                            htmlFor="rem-max-count"
                            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                          >
                            Number of Occurrences
                          </label>
                          <input
                            id="rem-max-count"
                            type="number"
                            min="1"
                            max="365"
                            value={maxOccurrences}
                            onChange={(e) => setMaxOccurrences(e.target.value)}
                            className={`${inputClassName} font-mono tabular-nums`}
                          />
                        </div>
                      )}
                    </>
                  )}

                  <div className="sm:col-span-12">
                    <label
                      htmlFor="rem-note"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Note (Optional)
                    </label>
                    <input
                      id="rem-note"
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Account number, supplier contact, or reminder note"
                      className={inputClassName}
                    />
                  </div>
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                    {formError}
                  </p>
                )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-[#1f302b]">
                <button
                  type="button"
                  onClick={() => {
                    resetFormToDate(dateIso);
                    if (initialShowReminderForm) {
                      onClose();
                    } else {
                      setShowForm(false);
                    }
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
                >
                  {initialShowReminderForm ? 'Cancel' : 'Back to Day Details'}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
                >
                  {editingReminderId ? 'Save Series Changes' : 'Save Reminder'}
                </button>
              </div>
            </form>
          ) : (
            <>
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

              {/* Reminders & Upcoming Bills Section */}
              <section
                aria-label="Reminders and bills on this date"
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-[#1f302b] dark:bg-[#0d1412]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BellRing className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Reminders & Bills on {formatCalendarDate(dateIso)}
                    </h3>
                  </div>
                  {onSaveReminder && (
                    <button
                      type="button"
                      onClick={() => {
                        resetFormToDate(dateIso);
                        setShowForm(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
                      <span>Add Reminder</span>
                    </button>
                  )}
                </div>

                {dayReminders.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    No bills or reminders scheduled on this date.
                  </p>
                ) : (
              <div className="mt-3 space-y-2">
                {dayReminders.map((occ) => {
                  const isPaid = occ.status === 'paid';
                  const isOverdue = occ.status === 'overdue';
                  const isRecurring = occ.reminder.recurrence !== 'none';
                  const showingDeleteScope = confirmDeleteId === occ.reminder.id;

                  return (
                    <div
                      key={`${occ.reminder.id}-${occ.occurrenceDate}`}
                      className={`rounded-lg border p-3 ${
                        isPaid
                          ? 'border-emerald-200/80 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                          : isOverdue
                            ? 'border-red-200 bg-red-50/70 dark:border-red-900/70 dark:bg-red-950/35'
                            : 'border-slate-200 bg-white dark:border-[#1f302b] dark:bg-[#111a18]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span
                              className={`text-sm font-semibold ${
                                isPaid
                                  ? 'line-through text-slate-500 dark:text-slate-400'
                                  : 'text-slate-900 dark:text-slate-50'
                              }`}
                            >
                              {occ.reminder.title}
                            </span>
                            {occ.reminder.amount !== undefined && occ.reminder.amount > 0 && (
                              <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                {formatCurrency(occ.reminder.amount, currency)}
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span
                              className={`font-semibold ${
                                isPaid
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : isOverdue
                                    ? 'text-red-700 dark:text-red-400'
                                    : 'text-sky-700 dark:text-sky-400'
                              }`}
                            >
                              {occ.urgencyLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              {isRecurring && <Repeat className="h-3 w-3" />}
                              <span>{formatRecurrenceLabel(occ.reminder)}</span>
                            </span>
                            {occ.reminder.note && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{occ.reminder.note}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {onToggleReminderPaid && (
                            <button
                              type="button"
                              onClick={() =>
                                onToggleReminderPaid(occ.reminder.id, occ.occurrenceDate)
                              }
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                isPaid
                                  ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200'
                                  : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                              }`}
                            >
                              {isPaid ? (
                                <>
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Reopen</span>
                                </>
                              ) : (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>Mark Paid</span>
                                </>
                              )}
                            </button>
                          )}

                          {!isPaid && onLogReminderAsExpense && (
                            <button
                              type="button"
                              onClick={() => {
                                onLogReminderAsExpense(occ);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Receipt className="h-3 w-3 text-teal-700 dark:text-emerald-400" />
                              <span>Log as Expense</span>
                            </button>
                          )}

                          {onSaveReminder && (
                            <button
                              type="button"
                              onClick={() => handleStartEditReminder(occ.reminder)}
                              aria-label={`Edit reminder '${occ.reminder.title}'`}
                              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-emerald-400 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {onDeleteReminder && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!isRecurring) {
                                  onDeleteReminder(occ.reminder.id, 'series');
                                } else {
                                  setConfirmDeleteId(
                                    showingDeleteScope ? null : occ.reminder.id,
                                  );
                                }
                              }}
                              aria-label={`Delete reminder '${occ.reminder.title}'`}
                              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-red-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-red-400 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {showingDeleteScope && onDeleteReminder && (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[11px] dark:border-[#1f302b]">
                          <span className="text-slate-600 dark:text-slate-300 font-medium">
                            Remove this date only or entire recurring series?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteReminder(occ.reminder.id, 'single', occ.occurrenceDate);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 whitespace-nowrap"
                            >
                              This date only
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteReminder(occ.reminder.id, 'series');
                                setConfirmDeleteId(null);
                              }}
                              className="rounded bg-red-600 px-2 py-1 font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                            >
                              All dates
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-1 text-slate-500 hover:text-slate-800 dark:text-slate-400"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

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
                  const display = getEntryDisplayInfo(
                    entry,
                    categories,
                    loans,
                    savingsGoals,
                  );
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
                          {display.categoryLabel}
                          {display.linkedLabel ? ` · ${display.linkedLabel}` : ''}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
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
                    </div>
                  );
                })}
              </div>
            )}
          </div>
            </>
          )}
        </div>

        {!showForm && (
          <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-[#1f302b]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

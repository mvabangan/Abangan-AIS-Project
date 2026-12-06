import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Pencil,
  PiggyBank,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BudgetCadence,
  BudgetEntry,
  CalendarReminder,
  CategoryDefinition,
  CurrencyCode,
  LedgerSummary,
  LoanObligation,
  ReminderOccurrence,
  SavingsGoal,
} from '../types/advisor.ts';
import {
  DEFAULT_PAGE_SIZE,
  buildSummarySparklines,
  expandReminderOccurrences,
  filterEntriesForPeriod,
  formatCalendarDate,
  formatCurrency,
  formatRecurrenceLabel,
  getActiveSavingsGoals,
  getCategoryMeta,
  getConciseReminderBadge,
  getDayBreakdown,
  getDueLoansAlertList,
  getDueRemindersAlertList,
  getEntryDisplayInfo,
  getFriendlyPeriodStatusText,
  getSavingsSummary,
  getTodayIsoDate,
  paginateItems,
  sortDayReminderOccurrences,
} from '../utils/finance.ts';
import { DayDetailsModal, type ReminderSaveInput } from './DayDetailsModal.tsx';
import { EditEntryModal } from './EditEntryModal.tsx';
import { MoneyBreakdownCharts } from './MoneyBreakdownCharts.tsx';
import { MonthlyCalendarWidget } from './MonthlyCalendarWidget.tsx';
import { PaginationControls } from './PaginationControls.tsx';
import { SummarySparkline } from './SummarySparkline.tsx';

interface LedgerViewProps {
  businessName: string;
  cadence: BudgetCadence;
  onChangeCadence: (cadence: BudgetCadence) => void;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  periodLabel: string;
  periodEntryCount: number;
  currency: CurrencyCode;
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
  dailyNotes: Record<string, string>;
  onSaveDailyNote: (dateIso: string, note: string) => void;
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  reminders?: CalendarReminder[];
  onSaveReminder?: (input: ReminderSaveInput) => void;
  onToggleReminderPaid?: (reminderId: string, occurrenceDate: string) => void;
  onDeleteReminder?: (
    reminderId: string,
    scope: 'single' | 'series',
    occurrenceDate?: string,
  ) => void;
  onLogReminderAsExpense?: (occurrence: ReminderOccurrence) => void;
  onUpdateEntry: (entry: BudgetEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearEntries: () => void;
  onGoToAddEntry: () => void;
  onGoToLoans: () => void;
  onGoToSavings: () => void;
  summary: LedgerSummary;
}

export function LedgerView({
  businessName,
  cadence,
  onChangeCadence,
  selectedDate,
  onSelectDate,
  periodLabel,
  periodEntryCount,
  currency,
  entries,
  categories,
  dailyNotes,
  onSaveDailyNote,
  loans,
  savingsGoals,
  reminders = [],
  onSaveReminder,
  onToggleReminderPaid,
  onDeleteReminder,
  onLogReminderAsExpense,
  onUpdateEntry,
  onDeleteEntry,
  onClearEntries,
  onGoToAddEntry,
  onGoToLoans,
  onGoToSavings,
  summary,
}: LedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [dateSort, setDateSort] = useState<'desc' | 'asc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [dismissedAlertSig, setDismissedAlertSig] = useState<string | null>(null);
  const [dismissedReminderSig, setDismissedReminderSig] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<BudgetEntry | null>(null);

  const savedNote = (dailyNotes[selectedDate] ?? '').trim();
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(savedNote);
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [dayModalDateIso, setDayModalDateIso] = useState(selectedDate);
  const [dayModalOpenReminderForm, setDayModalOpenReminderForm] = useState(false);
  const [showAllDayReminders, setShowAllDayReminders] = useState(false);
  const noteFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setIsEditingNote(false);
    setNoteDraft((dailyNotes[selectedDate] ?? '').trim());
    setNoteSavedFeedback(false);
    setShowAllDayReminders(false);
  }, [selectedDate]);

  useEffect(() => {
    if (!isEditingNote) {
      setNoteDraft((dailyNotes[selectedDate] ?? '').trim());
    }
  }, [dailyNotes, selectedDate, isEditingNote]);

  useEffect(() => {
    return () => {
      if (noteFeedbackTimerRef.current) {
        clearTimeout(noteFeedbackTimerRef.current);
      }
    };
  }, []);

  const dueAlerts = useMemo(() => getDueLoansAlertList(loans), [loans]);
  const alertSignature = dueAlerts
    .map((item) => `${item.loan.id}:${item.loan.nextDueDate ?? ''}`)
    .join('|');
  const showDueBanner =
    dueAlerts.length > 0 && dismissedAlertSig !== alertSignature;
  const hasUrgentOrOverdue = dueAlerts.some((item) => item.daysUntilDue <= 0);

  const todayIso = getTodayIsoDate();
  const dueReminderAlerts = useMemo(
    () => getDueRemindersAlertList(reminders, todayIso),
    [reminders, todayIso],
  );
  const reminderAlertSignature = dueReminderAlerts
    .map((occ) => `${occ.reminder.id}:${occ.occurrenceDate}:${occ.status}`)
    .join('|');
  const showReminderBanner =
    dueReminderAlerts.length > 0 && dismissedReminderSig !== reminderAlertSignature;
  const hasUrgentReminder = dueReminderAlerts.some((occ) => occ.daysUntilDue <= 0);

  const openDayModalFor = (targetDate: string, openForm = false) => {
    setDayModalDateIso(targetDate);
    setDayModalOpenReminderForm(openForm);
    setDayModalOpen(true);
  };

  const selectedDayReminders = useMemo(
    () =>
      sortDayReminderOccurrences(
        expandReminderOccurrences(reminders, selectedDate, selectedDate, todayIso),
      ),
    [reminders, selectedDate, todayIso],
  );
  const visibleDayReminders = showAllDayReminders
    ? selectedDayReminders
    : selectedDayReminders.slice(0, 2);
  const hasOverflowDayReminders = selectedDayReminders.length > 2;

  const sparklines = useMemo(
    () => buildSummarySparklines(entries, selectedDate, categories, 7),
    [entries, selectedDate, categories],
  );

  const handleSelectCalendarDate = (isoDate: string) => {
    onSelectDate(isoDate);
    setDateFilter(isoDate);
  };

  const handleClearDateFilter = () => {
    setDateFilter('');
  };

  const handleStartAddingOrEditingNote = () => {
    setNoteDraft(savedNote);
    setIsEditingNote(true);
    setNoteSavedFeedback(false);
  };

  const handleCancelNoteEdit = () => {
    setNoteDraft(savedNote);
    setIsEditingNote(false);
  };

  const handleSaveSelectedDayNote = () => {
    const trimmed = noteDraft.trim();
    onSaveDailyNote(selectedDate, trimmed);
    setIsEditingNote(false);
    if (trimmed) {
      setNoteSavedFeedback(true);
      if (noteFeedbackTimerRef.current) {
        clearTimeout(noteFeedbackTimerRef.current);
      }
      noteFeedbackTimerRef.current = setTimeout(() => {
        setNoteSavedFeedback(false);
      }, 2500);
    } else {
      setNoteSavedFeedback(false);
    }
  };

  const selectedDayBreakdown = useMemo(
    () => getDayBreakdown(selectedDate, entries, categories, dailyNotes),
    [selectedDate, entries, categories, dailyNotes],
  );

  const activeSavingsGoals = useMemo(
    () => getActiveSavingsGoals(savingsGoals),
    [savingsGoals],
  );
  const savingsSummary = useMemo(() => getSavingsSummary(savingsGoals), [savingsGoals]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matches = entries.filter((item) => {
      const matchesCategory =
        categoryFilter === 'all' || item.category === categoryFilter;
      const matchesDate = !dateFilter || item.dateLabel === dateFilter;
      const formattedDate = formatCalendarDate(item.dateLabel).toLowerCase();
      const catLabel = getCategoryMeta(item.category, categories).label.toLowerCase();
      const linkedLoanName = item.loanId
        ? (loans.find((l) => l.id === item.loanId)?.lenderName ?? '').toLowerCase()
        : '';
      const linkedGoalName = item.savingsGoalId
        ? (savingsGoals.find((g) => g.id === item.savingsGoalId)?.name ?? '').toLowerCase()
        : '';
      const matchesSearch =
        !q ||
        item.description.toLowerCase().includes(q) ||
        item.dateLabel.toLowerCase().includes(q) ||
        formattedDate.includes(q) ||
        catLabel.includes(q) ||
        linkedLoanName.includes(q) ||
        linkedGoalName.includes(q);
      return matchesCategory && matchesDate && matchesSearch;
    });

    return [...matches].sort((a, b) => {
      const cmp = a.dateLabel.localeCompare(b.dateLabel);
      return dateSort === 'desc' ? -cmp : cmp;
    });
  }, [entries, categories, loans, savingsGoals, categoryFilter, dateFilter, searchQuery, dateSort]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, dateFilter, dateSort]);

  const paginatedEntries = useMemo(
    () => paginateItems(filteredEntries, currentPage, DEFAULT_PAGE_SIZE),
    [filteredEntries, currentPage],
  );

  useEffect(() => {
    if (currentPage !== paginatedEntries.currentPage) {
      setCurrentPage(paginatedEntries.currentPage);
    }
  }, [currentPage, paginatedEntries.currentPage]);

  const completenessText = getFriendlyPeriodStatusText(
    summary,
    cadence,
    periodEntryCount,
  );

  const loanTone =
    summary.debtToIncomePercent > 25
      ? 'rose'
      : summary.debtToIncomePercent > 15
        ? 'amber'
        : 'emerald';

  const surplusTone =
    summary.netSurplusAfterHouseholdAndLoans < 0
      ? 'rose'
      : summary.netSurplusAfterHouseholdAndLoans === 0
        ? 'amber'
        : 'emerald';

  return (
    <div className="space-y-6">
      {/* Loan Due-Date Notification Bar (Orange Warning vs Red Due Today/Overdue) */}
      {showDueBanner && (
        <section
          role="region"
          aria-label="Upcoming loan payment reminder"
          className={`rounded-xl border px-4 py-3.5 ${
            hasUrgentOrOverdue
              ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-900/80 dark:bg-red-950/45 dark:text-red-100'
              : 'border-orange-300 bg-orange-50 text-orange-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  hasUrgentOrOverdue
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-orange-700 dark:text-amber-400'
                }`}
              />
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold">
                  {hasUrgentOrOverdue
                    ? 'Loan Payment Due Today or Overdue'
                    : dueAlerts.length === 1
                      ? 'Upcoming Loan Payment Reminder'
                      : `${dueAlerts.length} Loan Payments Due Soon`}
                </p>
                <ul className="space-y-1 text-xs">
                  {dueAlerts.map(({ loan, urgencyLabel }) => (
                    <li
                      key={loan.id}
                      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
                    >
                      <span className="font-semibold">{loan.lenderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium tabular-nums">
                        {formatCurrency(loan.paymentPerPeriod, currency)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {loan.nextDueDate
                          ? formatCalendarDate(loan.nextDueDate)
                          : 'Due soon'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold">{urgencyLabel}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={onGoToLoans}
                className={`rounded-lg border bg-white px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap dark:bg-[#111a18] ${
                  hasUrgentOrOverdue
                    ? 'border-red-300 text-red-900 hover:bg-red-50 dark:border-red-800 dark:text-red-200 dark:hover:bg-red-950/60'
                    : 'border-orange-300 text-orange-950 hover:bg-orange-50 dark:border-amber-800 dark:text-amber-200 dark:hover:bg-amber-950/60'
                }`}
              >
                View My Loans
              </button>
              <button
                type="button"
                onClick={() => setDismissedAlertSig(alertSignature)}
                aria-label="Dismiss loan reminder"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Upcoming Calendar Reminders & Bills Notification Bar */}
      {showReminderBanner && (
        <section
          role="region"
          aria-label="Upcoming reminders and bills"
          data-testid="reminders-alert-banner"
          className={`rounded-xl border px-4 py-3.5 ${
            hasUrgentReminder
              ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-900/80 dark:bg-red-950/45 dark:text-red-100'
              : 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-100'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <BellRing
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  hasUrgentReminder
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-sky-700 dark:text-sky-400'
                }`}
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs font-semibold">
                  {hasUrgentReminder
                    ? 'Bills & Reminders Due Today or Overdue'
                    : dueReminderAlerts.length === 1
                      ? 'Upcoming Bill / Reminder Alert'
                      : `${dueReminderAlerts.length} Upcoming Bills & Reminders`}
                </p>

                <ul className="space-y-2">
                  {dueReminderAlerts.map((occ) => (
                    <li
                      key={`${occ.reminder.id}-${occ.occurrenceDate}`}
                      className="flex flex-col gap-2 rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-[#111a18]/90"
                    >
                      <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {occ.reminder.title}
                        </span>
                        {occ.reminder.amount !== undefined && occ.reminder.amount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatCurrency(occ.reminder.amount, currency)}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {formatCalendarDate(occ.occurrenceDate)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            occ.daysUntilDue <= 0
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-sky-700 dark:text-sky-400'
                          }`}
                        >
                          {occ.urgencyLabel}
                        </span>
                        {occ.reminder.recurrence !== 'none' && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span aria-hidden="true">·</span>
                            <Repeat className="h-3 w-3" />
                            <span>{formatRecurrenceLabel(occ.reminder)}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {onToggleReminderPaid && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleReminderPaid(occ.reminder.id, occ.occurrenceDate)
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Check className="h-3 w-3" />
                            <span>Mark Paid</span>
                          </button>
                        )}
                        {onLogReminderAsExpense && (
                          <button
                            type="button"
                            onClick={() => onLogReminderAsExpense(occ)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
                          >
                            <Receipt className="h-3 w-3 text-teal-700 dark:text-emerald-400" />
                            <span>Log as Expense</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openDayModalFor(occ.occurrenceDate, false)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
                        >
                          Open Day
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDismissedReminderSig(reminderAlertSignature)}
              aria-label="Dismiss upcoming reminders"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Clean Store Overview Header */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {businessName || 'My Store'}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200 font-mono tabular-nums">
                {cadence === 'all_time'
                  ? 'All-Time'
                  : cadence === 'daily'
                    ? 'Daily'
                    : 'Weekly'}{' '}
                · {periodLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {periodEntryCount} {periodEntryCount === 1 ? 'entry' : 'entries'} in period
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{currency}</span>
              <span aria-hidden="true">·</span>
              <span>{completenessText}</span>
            </div>
          </div>

          <div className="shrink-0">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Tracking Period
            </span>
            <div
              role="group"
              aria-label="Tracking period"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-[#243833] dark:bg-[#0b1110]"
            >
              <button
                type="button"
                onClick={() => onChangeCadence('all_time')}
                aria-pressed={cadence === 'all_time'}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  cadence === 'all_time'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-emerald-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                All-Time
              </button>
              <button
                type="button"
                onClick={() => onChangeCadence('daily')}
                aria-pressed={cadence === 'daily'}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  cadence === 'daily'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-emerald-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Daily
              </button>
              <button
                type="button"
                onClick={() => onChangeCadence('weekly')}
                aria-pressed={cadence === 'weekly'}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  cadence === 'weekly'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-emerald-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Weekly
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Summary KPI Cards with Mini Trend Sparklines */}
      <section aria-label="Store money summary" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300 font-mono tabular-nums">
            Showing{' '}
            {cadence === 'all_time'
              ? `All-Time cumulative totals (${periodLabel})`
              : cadence === 'daily'
                ? `Daily totals for ${periodLabel}`
                : `Weekly (7-day) totals for ${periodLabel}`}
          </span>
          <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {periodEntryCount} {periodEntryCount === 1 ? 'transaction' : 'transactions'} · 7-day sparklines
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <article className="flex h-full flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Sales
              </p>
              <SummarySparkline
                values={sparklines.sales}
                tone="emerald"
                label="7-day total sales trend"
              />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
              {formatCurrency(summary.totalIncome, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {summary.savingsWithdrawalsFromLedger > 0
                ? `+${formatCurrency(summary.savingsWithdrawalsFromLedger, currency)} savings returned`
                : 'Money coming in'}
            </p>
          </article>

          <article className="flex h-full flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Store Expenses
              </p>
              <SummarySparkline
                values={sparklines.expenses}
                tone="slate"
                label="7-day store expenses trend"
              />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
              {formatCurrency(
                summary.inventoryCosts +
                  summary.operatingExpenses +
                  summary.householdDraw,
                currency,
              )}
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>Supplies {formatCurrency(summary.inventoryCosts, currency)}</span>
              <span aria-hidden="true">·</span>
              <span>Bills {formatCurrency(summary.operatingExpenses, currency)}</span>
              {summary.householdDraw > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Personal {formatCurrency(summary.householdDraw, currency)}</span>
                </>
              )}
            </p>
          </article>

          <article className="flex h-full flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Loan Payments
              </p>
              <SummarySparkline
                values={sparklines.loanPayments}
                tone={loanTone}
                label="7-day loan payments trend"
              />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
              {formatCurrency(summary.existingLoanPayments, currency)}
            </p>
            <p
              className={`mt-1.5 text-xs font-medium font-mono tabular-nums ${
                summary.debtToIncomePercent > 25
                  ? 'text-red-700 dark:text-red-400'
                  : summary.debtToIncomePercent > 15
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {summary.debtToIncomePercent}% of total sales
            </p>
          </article>

          <article className="flex h-full flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Money Left Over
              </p>
              <SummarySparkline
                values={sparklines.surplus}
                tone={surplusTone}
                label="7-day money left over trend"
              />
            </div>
            <p
              className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                summary.netSurplusAfterHouseholdAndLoans < 0
                  ? 'text-red-700 dark:text-red-400'
                  : summary.netSurplusAfterHouseholdAndLoans === 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatCurrency(summary.netSurplusAfterHouseholdAndLoans, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {summary.savingsDepositsFromLedger > 0
                ? `-${formatCurrency(summary.savingsDepositsFromLedger, currency)} saved to goals`
                : 'After expenses, loans & savings'}
            </p>
          </article>
        </div>
      </section>

      {/* Where Your Money Goes + Compact Savings Goals Progress Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <MoneyBreakdownCharts
            summary={summary}
            cadence={cadence}
            periodLabel={periodLabel}
            currency={currency}
            entries={filterEntriesForPeriod(entries, cadence, selectedDate)}
            categories={categories}
          />
        </div>

        <section
          aria-label="Savings goals progress"
          data-testid="dashboard-savings-card"
          className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none lg:col-span-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <PiggyBank className="h-4 w-4 shrink-0 text-teal-700 dark:text-emerald-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                  Savings Goals
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {savingsSummary.goalCount}/{savingsSummary.maxGoals}
                </span>
              </div>
              <button
                type="button"
                onClick={onGoToSavings}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Manage</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {activeSavingsGoals.length === 0 ? (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-6 text-center dark:border-[#1f302b] dark:bg-[#0d1412]">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  No savings goals yet
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Set targets for an emergency fund or new equipment.
                </p>
                <button
                  type="button"
                  onClick={onGoToSavings}
                  className="mt-3 inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Savings Goal</span>
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3.5">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f302b] dark:bg-[#0d1412]">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Overall Saved
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(savingsSummary.totalSaved, currency)} /{' '}
                      {formatCurrency(savingsSummary.totalTarget, currency)}{' '}
                      <span className="text-teal-700 dark:text-emerald-400">
                        ({savingsSummary.percentComplete}%)
                      </span>
                    </span>
                  </div>
                  <div
                    className="mt-2 h-2 w-full overflow-hidden rounded bg-slate-200/80 dark:bg-[#1b2b27]"
                    role="progressbar"
                    aria-label="Overall savings goals progress"
                    aria-valuenow={savingsSummary.percentComplete}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      style={{ width: `${savingsSummary.percentComplete}%` }}
                      className="h-full rounded bg-teal-700 transition-all dark:bg-emerald-500"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  {activeSavingsGoals.slice(0, 3).map((goal) => {
                    const target = Math.max(0, Number(goal.targetAmount) || 0);
                    const saved = Math.max(0, Number(goal.currentAmount) || 0);
                    const pct =
                      target > 0
                        ? Math.min(100, Math.round((saved / target) * 100))
                        : 0;
                    return (
                      <div key={goal.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {goal.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                            {formatCurrency(saved, currency)} / {formatCurrency(target, currency)}{' '}
                            <span className="font-semibold text-teal-700 dark:text-emerald-400">
                              ({pct}%)
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded bg-slate-100 dark:bg-[#1b2b27]">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded bg-teal-600 transition-all dark:bg-emerald-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {activeSavingsGoals.length > 3 && (
            <button
              type="button"
              onClick={onGoToSavings}
              className="mt-3 text-left text-xs font-medium text-teal-700 hover:underline dark:text-emerald-400"
            >
              +{activeSavingsGoals.length - 3} more{' '}
              {activeSavingsGoals.length - 3 === 1 ? 'goal' : 'goals'} in Savings
            </button>
          )}
        </section>
      </div>

      {/* Interactive Monthly Calendar + Single Selected Date Note (+ Add Note / Edit Pencil) */}
      <section
        aria-label="Store calendar and daily notes"
        className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200/90 bg-white shadow-xs dark:divide-[#1f302b] dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none lg:grid-cols-12 lg:divide-y-0 lg:divide-x"
      >
        <div className="p-5 lg:col-span-5">
          <MonthlyCalendarWidget
            entries={entries}
            dailyNotes={dailyNotes}
            reminders={reminders}
            selectedDate={selectedDate}
            isFilteringByDate={Boolean(dateFilter)}
            onSelectDate={handleSelectCalendarDate}
            onClearDateFilter={handleClearDateFilter}
          />
        </div>

        <div className="flex flex-col justify-between p-5 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Day Snapshot · {formatCalendarDate(selectedDate)}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  In +{formatCurrency(selectedDayBreakdown.incomeTotal, currency)} · Out -
                  {formatCurrency(selectedDayBreakdown.expenseTotal, currency)} ·{' '}
                  {selectedDayBreakdown.entries.length}{' '}
                  {selectedDayBreakdown.entries.length === 1 ? 'entry' : 'entries'}
                  {selectedDayReminders.length > 0
                    ? ` · ${selectedDayReminders.length} ${
                        selectedDayReminders.length === 1 ? 'reminder' : 'reminders'
                      }`
                    : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openDayModalFor(selectedDate, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
                >
                  <BellRing className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Add Reminder</span>
                </button>
                <button
                  type="button"
                  onClick={() => openDayModalFor(selectedDate, false)}
                  aria-label="View Day Details"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Eye className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
                  <span>View Day Details</span>
                </button>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-[#1c2b27]">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
                {/* Left Column: Daily Note */}
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Daily Note · {formatCalendarDate(selectedDate)}
                    </span>
                    {noteSavedFeedback && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <Check className="h-3.5 w-3.5" />
                        <span>Note saved for {formatCalendarDate(selectedDate)}</span>
                      </span>
                    )}
                  </div>

                  {isEditingNote ? (
                    <div className="space-y-2.5">
                      <label htmlFor="selected-day-note" className="sr-only">
                        Daily Note for {formatCalendarDate(selectedDate)}
                      </label>
                      <textarea
                        id="selected-day-note"
                        rows={3}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Write what happened this day (e.g., busy market, rainy afternoon, cash box count)..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCancelNoteEdit}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveSelectedDayNote}
                          className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : savedNote ? (
                    <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-[#22352f] dark:bg-[#0d1412]">
                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                        {savedNote}
                      </p>
                      <button
                        type="button"
                        onClick={handleStartAddingOrEditingNote}
                        aria-label="Edit daily note"
                        title="Edit daily note"
                        className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-teal-700 dark:text-slate-400 dark:hover:bg-[#16221f] dark:hover:text-emerald-400 transition-colors shrink-0"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={handleStartAddingOrEditingNote}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
                        <span>Add Note</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Right Column: Compact Reminders Box (slim title + status chips only) */}
                <div
                  data-testid="day-snapshot-reminders"
                  className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-[#22352f] dark:bg-[#0d1412]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <BellRing className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        Reminders
                      </span>
                      {selectedDayReminders.length > 0 && (
                        <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 tabular-nums dark:bg-[#1a2a25] dark:text-slate-300">
                          {selectedDayReminders.length}
                        </span>
                      )}
                    </div>
                  </div>

                  {selectedDayReminders.length === 0 ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No reminders on this date
                      </p>
                      <button
                        type="button"
                        onClick={() => openDayModalFor(selectedDate, true)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                        <span>Add Reminder</span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      <ul className="space-y-1.5">
                        {visibleDayReminders.map((occ) => {
                          const badge = getConciseReminderBadge(occ);
                          const isPaid = occ.status === 'paid';
                          const dotClass =
                            badge.tone === 'paid'
                              ? 'bg-emerald-500 dark:bg-emerald-400'
                              : badge.tone === 'overdue'
                                ? 'bg-red-500 dark:bg-red-400'
                                : badge.tone === 'due_today'
                                  ? 'bg-amber-500 dark:bg-amber-400'
                                  : 'bg-sky-500 dark:bg-sky-400';
                          const badgeClass =
                            badge.tone === 'paid'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : badge.tone === 'overdue'
                                ? 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300'
                                : badge.tone === 'due_today'
                                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                                  : 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300';

                          return (
                            <li key={`${occ.reminder.id}-${occ.occurrenceDate}`}>
                              <button
                                type="button"
                                onClick={() => openDayModalFor(selectedDate, false)}
                                aria-label={`${occ.reminder.title} (${badge.label}) — Open Day Details`}
                                className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                                  isPaid
                                    ? 'border-emerald-200/80 bg-emerald-50/50 hover:bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/35'
                                    : badge.tone === 'overdue'
                                      ? 'border-red-200 bg-red-50/60 hover:bg-red-50 dark:border-red-900/70 dark:bg-red-950/25 dark:hover:bg-red-950/40'
                                      : 'border-slate-200 bg-white hover:border-teal-300 hover:bg-slate-50/80 dark:border-[#1f302b] dark:bg-[#111a18] dark:hover:border-emerald-800 dark:hover:bg-[#15211e]'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotClass}`}
                                  />
                                  <span
                                    className={`font-medium truncate ${
                                      isPaid
                                        ? 'line-through text-slate-500 dark:text-slate-400'
                                        : 'text-slate-800 dark:text-slate-100'
                                    }`}
                                  >
                                    {occ.reminder.title}
                                  </span>
                                </span>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                                >
                                  {badge.label}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>

                      {hasOverflowDayReminders && (
                        <button
                          type="button"
                          onClick={() => setShowAllDayReminders((prev) => !prev)}
                          aria-expanded={showAllDayReminders}
                          className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-medium text-teal-700 hover:underline dark:text-emerald-400"
                        >
                          {showAllDayReminders ? (
                            <>
                              <ChevronUp className="h-3 w-3" />
                              <span>Show less</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3 w-3" />
                              <span>+{selectedDayReminders.length - 2} more</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Transaction Table & Single Type Filter Dropdown */}
      <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-[#1f302b] lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[160px] sm:max-w-[220px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="search"
                aria-label="Search transactions"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search transactions..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label htmlFor="entry-type-filter" className="sr-only">
                Filter by category
              </label>
              <select
                id="entry-type-filter"
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-200 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({cat.flow === 'income' ? 'In' : 'Out'})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1">
              <input
                type="date"
                aria-label="Filter by date"
                value={dateFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setDateFilter(val);
                  if (val) onSelectDate(val);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={handleClearDateFilter}
                  aria-label="Clear date filter"
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300 dark:hover:bg-[#1c2b27] whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                setDateSort((prev) => (prev === 'desc' ? 'asc' : 'desc'))
              }
              aria-label="Sort entries by date"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] whitespace-nowrap shrink-0"
            >
              <ArrowDownUp className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>{dateSort === 'desc' ? 'Newest first' : 'Oldest first'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToAddEntry}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Record Transaction</span>
            </button>

            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearEntries}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300 dark:hover:bg-[#1c2b27] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear List</span>
              </button>
            )}
          </div>
        </div>

        {entries.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No sales or expenses recorded yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Use Record Transaction to log money coming in or going out for your store.
            </p>
            <div className="mt-4 flex items-center justify-center">
              <button
                type="button"
                onClick={onGoToAddEntry}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Record First Transaction</span>
              </button>
            </div>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No transactions match your search or filter.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-slate-100 dark:divide-[#1a2824] md:hidden">
              {paginatedEntries.items.map((entry) => {
                const meta = getCategoryMeta(entry.category, categories);
                const display = getEntryDisplayInfo(
                  entry,
                  categories,
                  loans,
                  savingsGoals,
                );
                const categoryColor = display.isSavingsPurchase
                  ? 'text-teal-700 dark:text-emerald-300'
                  : display.flow === 'income'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : meta.costBucket === 'household'
                      ? 'text-amber-700 dark:text-amber-400'
                      : meta.costBucket === 'loan_payment'
                        ? 'text-red-700 dark:text-red-400'
                        : meta.costBucket === 'savings_deposit'
                          ? 'text-teal-700 dark:text-emerald-300'
                          : 'text-slate-600 dark:text-slate-300';

                return (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-medium ${categoryColor}`}>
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
                  {paginatedEntries.items.map((entry) => {
                    const meta = getCategoryMeta(entry.category, categories);
                    const display = getEntryDisplayInfo(
                      entry,
                      categories,
                      loans,
                      savingsGoals,
                    );
                    const categoryColor = display.isSavingsPurchase
                      ? 'text-teal-700 dark:text-emerald-300'
                      : display.flow === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : meta.costBucket === 'household'
                          ? 'text-amber-700 dark:text-amber-400'
                          : meta.costBucket === 'loan_payment'
                            ? 'text-red-700 dark:text-red-400'
                            : meta.costBucket === 'savings_deposit'
                              ? 'text-teal-700 dark:text-emerald-300'
                              : 'text-slate-700 dark:text-slate-300';

                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-[#15211e] transition-colors"
                      >
                        <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums">
                          {formatCalendarDate(entry.dateLabel)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap ${categoryColor}`}
                        >
                          {display.categoryLabel}
                          {display.linkedLabel ? (
                            <span className="font-normal text-slate-500 dark:text-slate-400">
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
              currentPage={paginatedEntries.currentPage}
              totalPages={paginatedEntries.totalPages}
              totalItems={paginatedEntries.totalItems}
              startIndex={paginatedEntries.startIndex}
              endIndex={paginatedEntries.endIndex}
              onPageChange={setCurrentPage}
              ariaLabel="Dashboard transactions pagination"
              testId="dashboard-transactions-pagination"
            />
          </>
        )}
      </section>

      <DayDetailsModal
        isOpen={dayModalOpen}
        dateIso={dayModalDateIso}
        currency={currency}
        entries={entries}
        categories={categories}
        loans={loans}
        savingsGoals={savingsGoals}
        dailyNotes={dailyNotes}
        reminders={reminders}
        initialShowReminderForm={dayModalOpenReminderForm}
        onSaveReminder={onSaveReminder}
        onToggleReminderPaid={onToggleReminderPaid}
        onDeleteReminder={onDeleteReminder}
        onLogReminderAsExpense={onLogReminderAsExpense}
        onClose={() => {
          setDayModalOpen(false);
          setDayModalOpenReminderForm(false);
        }}
      />

      <EditEntryModal
        entry={editingEntry}
        currency={currency}
        entries={entries}
        categories={categories}
        loans={loans}
        savingsGoals={savingsGoals}
        onClose={() => setEditingEntry(null)}
        onSaveEntry={onUpdateEntry}
      />
    </div>
  );
}

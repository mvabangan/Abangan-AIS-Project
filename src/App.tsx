import { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { EMPTY_STORE_DATA } from './data/sampleStore.ts';
import { AddEntryView, type AddEntryPrefill } from './components/AddEntryView.tsx';
import { AdvisorView } from './components/AdvisorView.tsx';
import { type ReminderSaveInput } from './components/DayDetailsModal.tsx';
import { LedgerView } from './components/LedgerView.tsx';
import { LoansView } from './components/LoansView.tsx';
import { SavingsView } from './components/SavingsView.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { Sidebar, type WorkspaceTab } from './components/Sidebar.tsx';
import { WelcomeSetupModal } from './components/WelcomeSetupModal.tsx';
import { ZardChatWidget } from './components/ZardChatWidget.tsx';
import { ZardLogo } from './components/ZardLogo.tsx';
import { ZardPetAvatar } from './components/ZardPetAvatar.tsx';
import { ZardPetModal } from './components/ZardPetModal.tsx';
import type {
  AdvisorResponse,
  AnalyzeRequestPayload,
  BudgetCadence,
  BudgetEntry,
  CalendarReminder,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  ProposedLoan,
  ReminderOccurrence,
  SavingsGoal,
  TransactionFlow,
  ZardPetState,
} from './types/advisor.ts';
import {
  DEFAULT_CATEGORIES,
  MAX_SAVINGS_GOALS,
  calculateLedgerSummary,
  canCloseSavingsGoal,
  canDeleteCategory,
  canDeleteSavingsGoal,
  extractExplicitDateFromText,
  filterEntriesForPeriod,
  formatCalendarDate,
  formatCurrency,
  formatFriendlyAdvisorError,
  getActiveSavingsGoals,
  getCategoryMeta,
  getLinkedNetForSavingsGoal,
  getPeriodDateRange,
  getTodayIsoDate,
  hasProposedLoanInput,
  mergeSystemCategories,
  round2,
  syncLoansWithEntries,
  syncSavingsGoalsWithEntries,
  validateAdvisorRequest,
  validateNewCategoryLabel,
} from './utils/finance.ts';
import {
  buyZardShopItem,
  createDefaultZardPetState,
  getEffectiveCheckInStreak,
  hasCheckedInToday,
  normalizeZardPetState,
  performDailyCheckIn,
  toggleEquipZardShopItem,
  togglePetAvatarPlacement,
  type DailyCheckInResult,
} from './utils/pet.ts';

const STORAGE_KEY = 'zard_store_v3';
const THEME_STORAGE_KEY = 'zard_theme';
const UNDO_TIMEOUT_MS = 15_000;

export type ThemeMode = 'light' | 'dark';

type PendingDeleteItem =
  | { type: 'entry'; entry: BudgetEntry }
  | { type: 'loan'; loan: LoanObligation }
  | { type: 'savings_goal'; goal: SavingsGoal };

interface UndoBannerState {
  message: string;
  snapshot: {
    entries: BudgetEntry[];
    loans: LoanObligation[];
    savingsGoals: SavingsGoal[];
  };
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

interface PersistedWorkspace extends ZardPetState {
  hasCompletedSetup: boolean;
  businessName: string;
  cadence: BudgetCadence;
  currency: CurrencyCode;
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
  dailyNotes: Record<string, string>;
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  reminders: CalendarReminder[];
  proposedLoan: ProposedLoan;
  rawNotes: string;
  userQuestion: string;
  advisorResult: AdvisorResponse | null;
}

function getFreshFirstTimeWorkspace(): PersistedWorkspace {
  return {
    ...EMPTY_STORE_DATA,
    ...createDefaultZardPetState(),
    categories: [...DEFAULT_CATEGORIES],
    dailyNotes: {},
    savingsGoals: [],
    reminders: [],
    hasCompletedSetup: false,
    advisorResult: null,
  };
}

function loadInitialWorkspace(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getFreshFirstTimeWorkspace();
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    if (!parsed || typeof parsed !== 'object') return getFreshFirstTimeWorkspace();
    const fallback = getFreshFirstTimeWorkspace();
    const parsedEntries = Array.isArray(parsed.entries)
      ? parsed.entries
      : fallback.entries;
    const normalizedCategories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? mergeSystemCategories(parsed.categories)
        : [...DEFAULT_CATEGORIES];
    const rawLoans = Array.isArray(parsed.loans) ? parsed.loans : fallback.loans;
    const normalizedLoans = rawLoans.map((loan) => {
      const startDueDate =
        typeof loan.startDueDate === 'string' && loan.startDueDate.trim()
          ? loan.startDueDate
          : typeof loan.nextDueDate === 'string' && loan.nextDueDate.trim()
            ? loan.nextDueDate
            : undefined;
      if (typeof loan.initialBalance === 'number' && Number.isFinite(loan.initialBalance)) {
        return { ...loan, startDueDate };
      }
      const alreadyLinked = parsedEntries.reduce((sum, entry) => {
        if (entry.category === 'loan_payment' && entry.loanId === loan.id) {
          return sum + Math.max(0, Number(entry.amount) || 0);
        }
        return sum;
      }, 0);
      return {
        ...loan,
        startDueDate,
        initialBalance: round2((Number(loan.remainingBalance) || 0) + alreadyLinked),
      };
    });

    const rawGoals = Array.isArray(parsed.savingsGoals)
      ? parsed.savingsGoals
      : fallback.savingsGoals;
    const normalizedGoals: SavingsGoal[] = rawGoals
      .filter((g): g is SavingsGoal => Boolean(g && typeof g === 'object' && g.id && g.name))
      .map((goal) => {
        const current = Math.max(0, Number(goal.currentAmount) || 0);
        const linkedNet = getLinkedNetForSavingsGoal(
          goal.id,
          parsedEntries,
          normalizedCategories,
        );
        const initialAmount =
          typeof goal.initialAmount === 'number' && Number.isFinite(goal.initialAmount)
            ? goal.initialAmount
            : round2(current - linkedNet);
        return {
          id: goal.id,
          name: String(goal.name).trim(),
          targetAmount: Math.max(0, Number(goal.targetAmount) || 0),
          initialAmount,
          currentAmount: current,
          targetDate:
            typeof goal.targetDate === 'string' && goal.targetDate.trim()
              ? goal.targetDate.trim()
              : undefined,
          ...(goal.status === 'closed' ? { status: 'closed' as const } : {}),
          ...(typeof goal.closedAt === 'string' && goal.closedAt.trim()
            ? { closedAt: goal.closedAt.trim() }
            : {}),
        };
      });

    const normalizedPet = normalizeZardPetState(parsed);

    return {
      ...normalizedPet,
      hasCompletedSetup: Boolean(parsed.hasCompletedSetup),
      businessName:
        typeof parsed.businessName === 'string' && parsed.businessName.trim()
          ? parsed.businessName
          : fallback.businessName,
      cadence:
        parsed.cadence === 'daily' ||
        parsed.cadence === 'weekly' ||
        parsed.cadence === 'all_time'
          ? parsed.cadence
          : 'all_time',
      currency: parsed.currency ?? fallback.currency,
      entries: parsedEntries,
      categories: normalizedCategories,
      dailyNotes:
        parsed.dailyNotes && typeof parsed.dailyNotes === 'object'
          ? parsed.dailyNotes
          : {},
      loans: syncLoansWithEntries(normalizedLoans, parsedEntries),
      savingsGoals: syncSavingsGoalsWithEntries(
        normalizedGoals,
        parsedEntries,
        normalizedCategories,
      ),
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      proposedLoan: parsed.proposedLoan ?? fallback.proposedLoan,
      rawNotes:
        typeof parsed.rawNotes === 'string' ? parsed.rawNotes : fallback.rawNotes,
      userQuestion:
        typeof parsed.userQuestion === 'string'
          ? parsed.userQuestion
          : fallback.userQuestion,
      advisorResult: parsed.advisorResult ?? null,
    };
  } catch {
    return getFreshFirstTimeWorkspace();
  }
}

const TAB_BREADCRUMBS: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  add_entry: 'Record Transaction',
  loans: 'My Loans',
  savings: 'Savings',
  advisor: 'Chat with Zard',
};

export default function App() {
  const [workspace, setWorkspace] = useState<PersistedWorkspace>(loadInitialWorkspace);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [selectedDate, setSelectedDate] = useState(() => getTodayIsoDate());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [petModalOpen, setPetModalOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [entryPrefill, setEntryPrefill] = useState<AddEntryPrefill | null>(null);

  const [pendingDelete, setPendingDelete] = useState<PendingDeleteItem | null>(null);
  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      if (!workspace.hasCompletedSetup) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [workspace]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const periodRange = useMemo(
    () => getPeriodDateRange(workspace.cadence, selectedDate),
    [workspace.cadence, selectedDate],
  );

  const periodEntries = useMemo(
    () => filterEntriesForPeriod(workspace.entries, workspace.cadence, selectedDate),
    [workspace.entries, workspace.cadence, selectedDate],
  );

  const dashboardSummary = useMemo(
    () =>
      calculateLedgerSummary(
        periodEntries,
        workspace.loans,
        workspace.proposedLoan,
        workspace.cadence,
        workspace.rawNotes,
        workspace.categories,
        { useRecordedLoansOnly: true },
      ),
    [
      periodEntries,
      workspace.loans,
      workspace.proposedLoan,
      workspace.cadence,
      workspace.rawNotes,
      workspace.categories,
    ],
  );

  const summary = useMemo(
    () =>
      calculateLedgerSummary(
        periodEntries,
        workspace.loans,
        workspace.proposedLoan,
        workspace.cadence,
        workspace.rawNotes,
        workspace.categories,
      ),
    [
      periodEntries,
      workspace.loans,
      workspace.proposedLoan,
      workspace.cadence,
      workspace.rawNotes,
      workspace.categories,
    ],
  );

  const showUndoToast = (
    message: string,
    snapshot: {
      entries: BudgetEntry[];
      loans: LoanObligation[];
      savingsGoals: SavingsGoal[];
    },
  ) => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }
    setUndoBanner({ message, snapshot });
    undoTimerRef.current = setTimeout(() => {
      setUndoBanner(null);
      undoTimerRef.current = null;
    }, UNDO_TIMEOUT_MS);
  };

  const handleUndoDelete = () => {
    if (!undoBanner) return;
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const { entries, loans, savingsGoals } = undoBanner.snapshot;
    setWorkspace((prev) => ({
      ...prev,
      entries,
      loans,
      savingsGoals: syncSavingsGoalsWithEntries(savingsGoals, entries, prev.categories),
    }));
    setUndoBanner(null);
  };

  const handleDismissUndo = () => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoBanner(null);
  };

  const handleCompleteWelcomeSetup = (storeName: string, currency: CurrencyCode) => {
    setWorkspace((prev) => ({
      ...prev,
      hasCompletedSetup: true,
      businessName: storeName,
      currency,
    }));
  };

  const handleSaveSettings = (
    storeName: string,
    currency: CurrencyCode,
    nextTheme: ThemeMode,
  ) => {
    setTheme(nextTheme);
    setWorkspace((prev) => ({
      ...prev,
      hasCompletedSetup: true,
      businessName: storeName,
      currency,
    }));
  };

  const handleAddEntry = (entry: Omit<BudgetEntry, 'id'>) => {
    const newEntry: BudgetEntry = {
      ...entry,
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setWorkspace((prev) => {
      const nextEntries = [newEntry, ...prev.entries];
      return {
        ...prev,
        entries: nextEntries,
        loans: syncLoansWithEntries(prev.loans, nextEntries),
        savingsGoals: syncSavingsGoalsWithEntries(
          prev.savingsGoals,
          nextEntries,
          prev.categories,
        ),
      };
    });
  };

  const handleUpdateEntry = (updatedEntry: BudgetEntry) => {
    setWorkspace((prev) => {
      const nextEntries = prev.entries.map((item) =>
        item.id === updatedEntry.id ? updatedEntry : item,
      );
      return {
        ...prev,
        entries: nextEntries,
        loans: syncLoansWithEntries(prev.loans, nextEntries),
        savingsGoals: syncSavingsGoalsWithEntries(
          prev.savingsGoals,
          nextEntries,
          prev.categories,
        ),
      };
    });
  };

  const handleRequestDeleteEntry = (id: string) => {
    const target = workspace.entries.find((e) => e.id === id);
    if (!target) return;
    setPendingDelete({ type: 'entry', entry: target });
  };

  const handleRequestDeleteLoan = (id: string) => {
    const target = workspace.loans.find((l) => l.id === id);
    if (!target) return;
    setPendingDelete({ type: 'loan', loan: target });
  };

  const handleRequestDeleteSavingsGoal = (id: string) => {
    const target = workspace.savingsGoals.find((g) => g.id === id);
    if (!target) return;
    if (!canDeleteSavingsGoal(target, workspace.currency).allowed) return;
    setPendingDelete({ type: 'savings_goal', goal: target });
  };

  const handleConfirmPendingDelete = () => {
    if (!pendingDelete) return;
    const snapshot = {
      entries: workspace.entries,
      loans: workspace.loans,
      savingsGoals: workspace.savingsGoals,
    };

    if (pendingDelete.type === 'entry') {
      const targetId = pendingDelete.entry.id;
      const targetDesc = pendingDelete.entry.description;
      setWorkspace((prev) => {
        const nextEntries = prev.entries.filter((item) => item.id !== targetId);
        return {
          ...prev,
          entries: nextEntries,
          loans: syncLoansWithEntries(prev.loans, nextEntries),
          savingsGoals: syncSavingsGoalsWithEntries(
            prev.savingsGoals,
            nextEntries,
            prev.categories,
          ),
        };
      });
      setPendingDelete(null);
      showUndoToast(`Deleted "${targetDesc}"`, snapshot);
      return;
    }

    if (pendingDelete.type === 'savings_goal') {
      if (!canDeleteSavingsGoal(pendingDelete.goal, workspace.currency).allowed) {
        setPendingDelete(null);
        return;
      }
      const targetGoalId = pendingDelete.goal.id;
      const targetGoalName = pendingDelete.goal.name;
      setWorkspace((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.filter((goal) => goal.id !== targetGoalId),
      }));
      setPendingDelete(null);
      showUndoToast(`Deleted savings goal "${targetGoalName}"`, snapshot);
      return;
    }

    const targetLoanId = pendingDelete.loan.id;
    const targetLender = pendingDelete.loan.lenderName;
    setWorkspace((prev) => ({
      ...prev,
      loans: prev.loans.filter((loan) => loan.id !== targetLoanId),
      entries: prev.entries.map((entry) =>
        entry.loanId === targetLoanId && !entry.loanName
          ? { ...entry, loanName: targetLender }
          : entry,
      ),
    }));
    setPendingDelete(null);
    showUndoToast(`Removed loan "${targetLender}"`, snapshot);
  };

  const handleClearEntries = () => {
    const snapshot = {
      entries: workspace.entries,
      loans: workspace.loans,
      savingsGoals: workspace.savingsGoals,
    };
    setWorkspace((prev) => ({
      ...prev,
      entries: [],
      loans: syncLoansWithEntries(prev.loans, []),
      savingsGoals: syncSavingsGoalsWithEntries(prev.savingsGoals, [], prev.categories),
      advisorResult: null,
    }));
    showUndoToast('Cleared all transactions', snapshot);
  };

  const handleSaveDailyNote = (dateIso: string, note: string) => {
    setWorkspace((prev) => {
      const nextNotes = { ...prev.dailyNotes };
      if (note.trim()) {
        nextNotes[dateIso] = note;
      } else {
        delete nextNotes[dateIso];
      }
      return {
        ...prev,
        dailyNotes: nextNotes,
      };
    });
  };

  const handleSaveReminder = (input: ReminderSaveInput) => {
    setWorkspace((prev) => {
      if (input.id) {
        return {
          ...prev,
          reminders: prev.reminders.map((rem) =>
            rem.id === input.id
              ? {
                  ...rem,
                  title: input.title,
                  amount: input.amount,
                  categoryId: input.categoryId,
                  note: input.note,
                  startDate: input.startDate,
                  leadDays: input.leadDays,
                  recurrence: input.recurrence,
                  monthlyDays: input.monthlyDays,
                  endCondition: input.endCondition,
                  endDate: input.endDate,
                  maxOccurrences: input.maxOccurrences,
                }
              : rem,
          ),
        };
      }

      const newReminder: CalendarReminder = {
        id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: input.title,
        amount: input.amount,
        categoryId: input.categoryId,
        note: input.note,
        startDate: input.startDate,
        leadDays: input.leadDays,
        recurrence: input.recurrence,
        monthlyDays: input.monthlyDays,
        endCondition: input.endCondition,
        endDate: input.endDate,
        maxOccurrences: input.maxOccurrences,
        completedDates: [],
        skippedDates: [],
        createdAt: getTodayIsoDate(),
      };
      return {
        ...prev,
        reminders: [...prev.reminders, newReminder],
      };
    });
  };

  const handleToggleReminderPaid = (reminderId: string, occurrenceDate: string) => {
    setWorkspace((prev) => ({
      ...prev,
      reminders: prev.reminders.map((rem) => {
        if (rem.id !== reminderId) return rem;
        const exists = rem.completedDates.includes(occurrenceDate);
        return {
          ...rem,
          completedDates: exists
            ? rem.completedDates.filter((d) => d !== occurrenceDate)
            : [...rem.completedDates, occurrenceDate],
        };
      }),
    }));
  };

  const handleDeleteReminder = (
    reminderId: string,
    scope: 'single' | 'series',
    occurrenceDate?: string,
  ) => {
    setWorkspace((prev) => {
      if (scope === 'single' && occurrenceDate) {
        return {
          ...prev,
          reminders: prev.reminders.map((rem) => {
            if (rem.id !== reminderId) return rem;
            const prevSkipped = rem.skippedDates ?? [];
            if (prevSkipped.includes(occurrenceDate)) return rem;
            return {
              ...rem,
              skippedDates: [...prevSkipped, occurrenceDate],
            };
          }),
        };
      }
      return {
        ...prev,
        reminders: prev.reminders.filter((rem) => rem.id !== reminderId),
      };
    });
  };

  const handleLogReminderAsExpense = (occ: ReminderOccurrence) => {
    const targetCategoryId = occ.reminder.categoryId || 'operating';
    const meta = getCategoryMeta(targetCategoryId, workspace.categories);
    setEntryPrefill({
      id: `prefill-${Date.now()}`,
      flow: meta.flow,
      category: meta.id,
      amount: occ.reminder.amount,
      description: occ.reminder.title,
      dateLabel: occ.occurrenceDate,
      reminderId: occ.reminder.id,
      reminderOccurrenceDate: occ.occurrenceDate,
    });
    setActiveTab('add_entry');
  };

  const handleConsumePrefill = (reminderId?: string, occurrenceDate?: string) => {
    setEntryPrefill(null);
    if (reminderId && occurrenceDate) {
      setWorkspace((prev) => ({
        ...prev,
        reminders: prev.reminders.map((rem) => {
          if (rem.id !== reminderId) return rem;
          if (rem.completedDates.includes(occurrenceDate)) return rem;
          return {
            ...rem,
            completedDates: [...rem.completedDates, occurrenceDate],
          };
        }),
      }));
    }
  };

  const handleAddCategory = (
    label: string,
    flow: TransactionFlow,
  ): { ok: boolean; error?: string } => {
    const validation = validateNewCategoryLabel(label, workspace.categories);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }
    const id = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextCategory: CategoryDefinition = {
      id,
      label: validation.trimmed,
      flow,
      isBuiltIn: false,
      costBucket: flow === 'expense' ? 'operating' : undefined,
    };
    setWorkspace((prev) => ({
      ...prev,
      categories: [...prev.categories, nextCategory],
    }));
    return { ok: true };
  };

  const handleDeleteCategory = (
    categoryId: string,
  ): { ok: boolean; error?: string } => {
    const check = canDeleteCategory(
      categoryId,
      workspace.entries,
      workspace.categories,
    );
    if (!check.allowed) {
      return { ok: false, error: check.reason };
    }
    setWorkspace((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== categoryId),
    }));
    return { ok: true };
  };

  const handleAddLoan = (loan: Omit<LoanObligation, 'id'>) => {
    const baseBalance = Math.max(0, Number(loan.remainingBalance) || 0);
    const startDueDate = loan.startDueDate || loan.nextDueDate || getTodayIsoDate();
    const newLoan: LoanObligation = {
      ...loan,
      id: `loan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      initialBalance: baseBalance,
      remainingBalance: baseBalance,
      startDueDate,
      nextDueDate: loan.nextDueDate || startDueDate,
    };
    setWorkspace((prev) => ({
      ...prev,
      loans: [...prev.loans, newLoan],
    }));
  };

  const handleAddSavingsGoal = (goal: {
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate?: string;
  }): { ok: boolean; error?: string } => {
    if (getActiveSavingsGoals(workspace.savingsGoals).length >= MAX_SAVINGS_GOALS) {
      return {
        ok: false,
        error: `You can track up to ${MAX_SAVINGS_GOALS} active savings goals at a time.`,
      };
    }
    const trimmedName = goal.name.trim();
    if (!trimmedName) {
      return { ok: false, error: 'Please enter a name for this savings goal.' };
    }
    if (!Number.isFinite(goal.targetAmount) || goal.targetAmount <= 0) {
      return { ok: false, error: 'Target amount must be greater than zero.' };
    }
    const initial = round2(Math.max(0, goal.currentAmount));
    const newGoal: SavingsGoal = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmedName,
      targetAmount: round2(goal.targetAmount),
      initialAmount: initial,
      currentAmount: initial,
      targetDate: goal.targetDate?.trim() || undefined,
    };
    setWorkspace((prev) => ({
      ...prev,
      savingsGoals: syncSavingsGoalsWithEntries(
        [...prev.savingsGoals, newGoal],
        prev.entries,
        prev.categories,
      ),
    }));
    return { ok: true };
  };

  const handleUpdateSavingsGoal = (
    goalId: string,
    updates: {
      name: string;
      targetAmount: number;
      currentAmount: number;
      targetDate?: string;
    },
  ): { ok: boolean; error?: string } => {
    const trimmedName = updates.name.trim();
    if (!trimmedName) {
      return { ok: false, error: 'Please enter a name for this savings goal.' };
    }
    if (!Number.isFinite(updates.targetAmount) || updates.targetAmount <= 0) {
      return { ok: false, error: 'Target amount must be greater than zero.' };
    }
    setWorkspace((prev) => {
      const linkedNet = getLinkedNetForSavingsGoal(goalId, prev.entries, prev.categories);
      const nextInitialAmount = round2(Math.max(0, updates.currentAmount) - linkedNet);
      const nextGoals = prev.savingsGoals.map((goal) =>
        goal.id === goalId
          ? {
              ...goal,
              name: trimmedName,
              targetAmount: round2(updates.targetAmount),
              initialAmount: nextInitialAmount,
              currentAmount: round2(Math.max(0, updates.currentAmount)),
              targetDate: updates.targetDate?.trim() || undefined,
            }
          : goal,
      );
      return {
        ...prev,
        savingsGoals: syncSavingsGoalsWithEntries(
          nextGoals,
          prev.entries,
          prev.categories,
        ),
      };
    });
    return { ok: true };
  };

  const handleCloseSavingsGoal = (
    goalId: string,
  ): { ok: boolean; message?: string; error?: string } => {
    const targetGoal = workspace.savingsGoals.find((goal) => goal.id === goalId);
    if (!targetGoal) {
      return { ok: false, error: 'Savings goal not found.' };
    }
    if (!canCloseSavingsGoal(targetGoal)) {
      return {
        ok: false,
        error: 'Reach your target amount first before closing this goal.',
      };
    }

    const savedAmount = round2(Math.max(0, Number(targetGoal.currentAmount) || 0));
    const closeDate = getTodayIsoDate();

    setWorkspace((prev) => {
      const currentTarget = prev.savingsGoals.find((goal) => goal.id === goalId);
      if (!currentTarget || !canCloseSavingsGoal(currentTarget)) return prev;

      const returnAmount = round2(Math.max(0, Number(currentTarget.currentAmount) || 0));
      const closureEntry: BudgetEntry | null =
        returnAmount > 0
          ? {
              id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              dateLabel: closeDate,
              category: 'savings_withdrawal',
              description: `Closed goal "${currentTarget.name}" (returned to Money Left Over)`,
              amount: returnAmount,
              savingsGoalId: currentTarget.id,
              savingsDestination: 'return_to_cash',
            }
          : null;

      const nextEntries = closureEntry ? [closureEntry, ...prev.entries] : prev.entries;
      const nextGoals: SavingsGoal[] = prev.savingsGoals.map((goal) =>
        goal.id === goalId
          ? { ...goal, status: 'closed' as const, closedAt: closeDate }
          : goal,
      );

      return {
        ...prev,
        entries: nextEntries,
        savingsGoals: syncSavingsGoalsWithEntries(
          nextGoals,
          nextEntries,
          prev.categories,
        ),
      };
    });

    return {
      ok: true,
      message: `Closed "${targetGoal.name}" and returned ${formatCurrency(savedAmount, workspace.currency)} to Money Left Over.`,
    };
  };

  const handleResetAccount = () => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setUndoBanner(null);
    setPendingDelete(null);
    setSettingsOpen(false);
    setPetModalOpen(false);
    setChatOpen(false);
    setEntryPrefill(null);
    setAnalysisError(null);
    setActiveTab('dashboard');
    setSelectedDate(getTodayIsoDate());
    setTheme('light');
    setWorkspace(getFreshFirstTimeWorkspace());
  };

  const todayIso = getTodayIsoDate();
  const petState: ZardPetState = {
    zardPoints: workspace.zardPoints,
    checkInStreak: workspace.checkInStreak,
    lastCheckInDate: workspace.lastCheckInDate,
    ownedPetItems: workspace.ownedPetItems,
    equippedAccessoryId: workspace.equippedAccessoryId,
    equippedBackdropId: workspace.equippedBackdropId,
    showPetOnChatBubble: workspace.showPetOnChatBubble,
    showPetOnBrandLogo: workspace.showPetOnBrandLogo,
  };
  const checkedInToday = hasCheckedInToday(petState, todayIso);
  const effectiveCheckInStreak = getEffectiveCheckInStreak(petState, todayIso);

  const handleDailyCheckIn = (): DailyCheckInResult => {
    const result = performDailyCheckIn(petState, getTodayIsoDate());
    if (!result.alreadyCheckedIn) {
      setWorkspace((prev) => ({
        ...prev,
        ...result.state,
      }));
    }
    return result;
  };

  const handleBuyPetItem = (itemId: string): { ok: boolean; error?: string } => {
    const result = buyZardShopItem(petState, itemId);
    if (result.ok) {
      setWorkspace((prev) => ({
        ...prev,
        ...result.state,
      }));
    }
    return { ok: result.ok, error: result.error };
  };

  const handleToggleEquipPetItem = (itemId: string) => {
    const nextPet = toggleEquipZardShopItem(petState, itemId);
    setWorkspace((prev) => ({
      ...prev,
      ...nextPet,
    }));
  };

  const handleTogglePetPlacement = (target: 'chatBubble' | 'brandLogo') => {
    const nextPet = togglePetAvatarPlacement(petState, target);
    setWorkspace((prev) => ({
      ...prev,
      ...nextPet,
    }));
  };

  const handlePayLoan = (payload: {
    loanId: string;
    dateLabel: string;
    amount: number;
    description: string;
  }) => {
    setWorkspace((prev) => {
      const matchedLoan = prev.loans.find((l) => l.id === payload.loanId);
      const newEntry: BudgetEntry = {
        id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        dateLabel: payload.dateLabel,
        category: 'loan_payment',
        description: payload.description,
        amount: payload.amount,
        loanId: payload.loanId,
        ...(matchedLoan ? { loanName: matchedLoan.lenderName } : {}),
      };
      const nextEntries = [newEntry, ...prev.entries];
      return {
        ...prev,
        entries: nextEntries,
        loans: syncLoansWithEntries(prev.loans, nextEntries),
        savingsGoals: syncSavingsGoalsWithEntries(
          prev.savingsGoals,
          nextEntries,
          prev.categories,
        ),
      };
    });
  };

  const requestAdvisorAnalysis = async (
    questionOverride?: string,
  ): Promise<AdvisorResponse> => {
    const effectiveQuestion =
      questionOverride !== undefined ? questionOverride : workspace.userQuestion;
    const todayIso = getTodayIsoDate();
    const explicitQuestionDate = extractExplicitDateFromText(
      effectiveQuestion,
      todayIso,
    );

    const payload: AnalyzeRequestPayload = {
      businessName: workspace.businessName,
      cadence: workspace.cadence,
      selectedDate:
        explicitQuestionDate ??
        (workspace.cadence === 'all_time'
          ? activeTab === 'dashboard'
            ? selectedDate
            : todayIso
          : undefined),
      currency: workspace.currency,
      entries: workspace.entries,
      categories: workspace.categories,
      dailyNotes: workspace.dailyNotes,
      loans: workspace.loans,
      savingsGoals: workspace.savingsGoals,
      reminders: workspace.reminders,
      proposedLoan: {
        ...workspace.proposedLoan,
        enabled: hasProposedLoanInput(workspace.proposedLoan),
      },
      rawNotes: workspace.rawNotes,
      userQuestion: effectiveQuestion,
    };

    const validation = validateAdvisorRequest(payload);
    if (!validation.valid) {
      throw new Error(
        validation.error ?? 'Please add some store numbers or a question first.',
      );
    }

    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    let data: Partial<AdvisorResponse> & { error?: string } = {};
    try {
      data = (await response.json()) as Partial<AdvisorResponse> & {
        error?: string;
      };
    } catch {
      // Non-JSON response
    }

    if (!response.ok) {
      throw new Error(
        formatFriendlyAdvisorError(data?.error ?? '', response.status),
      );
    }

    const advisorResult = data as AdvisorResponse;
    setWorkspace((prev) => ({
      ...prev,
      userQuestion:
        questionOverride !== undefined ? questionOverride : prev.userQuestion,
      advisorResult,
    }));
    return advisorResult;
  };

  const handleRunAnalysis = async (
    questionOverride?: string,
  ): Promise<AdvisorResponse | void> => {
    setActiveTab('advisor');
    setAnalysisError(null);
    setIsAnalyzing(true);
    try {
      return await requestAdvisorAnalysis(questionOverride);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : '';
      setAnalysisError(formatFriendlyAdvisorError(raw));
    } finally {
      setIsAnalyzing(false);
    }
  };

  if (!workspace.hasCompletedSetup) {
    return (
      <WelcomeSetupModal
        initialCurrency={workspace.currency}
        onCompleteSetup={handleCompleteWelcomeSetup}
      />
    );
  }

  return (
    <div className="flex min-h-screen overflow-x-clip bg-slate-50 text-slate-900 dark:bg-[#090d0c] dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        entryCount={workspace.entries.length}
        loanCount={workspace.loans.length}
        savingsCount={getActiveSavingsGoals(workspace.savingsGoals).length}
        showPetOnBrandLogo={workspace.showPetOnBrandLogo}
        equippedAccessoryId={workspace.equippedAccessoryId}
        equippedBackdropId={workspace.equippedBackdropId}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Top Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm px-3 py-3 sm:px-6 lg:px-8 dark:border-[#1c2b27] dark:bg-[#0c1311]/95">
          <div className="flex items-center gap-2 min-w-0">
            {workspace.showPetOnBrandLogo ? (
              <ZardPetAvatar
                backdropId={workspace.equippedBackdropId}
                accessoryId={workspace.equippedAccessoryId}
                className="h-7 w-7 shrink-0 lg:hidden"
              />
            ) : (
              <ZardLogo className="h-7 w-7 shrink-0 lg:hidden" />
            )}
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden lg:inline whitespace-nowrap">
                Zard
              </span>
              <span
                className="text-slate-300 dark:text-slate-600 hidden lg:inline"
                aria-hidden="true"
              >
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-50 truncate">
                {TAB_BREADCRUMBS[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPetModalOpen(true)}
              data-testid="header-pet-badge"
              aria-label={`Open Zard Pet Profile (${workspace.zardPoints} points)`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
            >
              <ZardPetAvatar
                backdropId={workspace.equippedBackdropId}
                accessoryId={workspace.equippedAccessoryId}
                className="h-4 w-4 shrink-0"
              />
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                <Coins className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                {workspace.zardPoints} pts
              </span>
              {!checkedInToday ? (
                <span className="hidden sm:inline text-[11px] font-semibold text-teal-700 dark:text-emerald-400">
                  · Check In
                </span>
              ) : (
                <span className="hidden sm:inline font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                  · {effectiveCheckInStreak}d
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('advisor')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'advisor'
                  ? 'bg-teal-800 text-white dark:bg-emerald-500 dark:text-slate-950'
                  : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Chat with Zard</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full min-w-0 max-w-[1160px] flex-1 overflow-x-hidden px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:pb-24">
          {activeTab === 'dashboard' && (
            <LedgerView
              businessName={workspace.businessName}
              cadence={workspace.cadence}
              onChangeCadence={(cadence) =>
                setWorkspace((prev) => ({ ...prev, cadence }))
              }
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              periodLabel={periodRange.label}
              periodEntryCount={periodEntries.length}
              currency={workspace.currency}
              entries={workspace.entries}
              categories={workspace.categories}
              dailyNotes={workspace.dailyNotes}
              onSaveDailyNote={handleSaveDailyNote}
              loans={workspace.loans}
              savingsGoals={workspace.savingsGoals}
              reminders={workspace.reminders}
              onSaveReminder={handleSaveReminder}
              onToggleReminderPaid={handleToggleReminderPaid}
              onDeleteReminder={handleDeleteReminder}
              onLogReminderAsExpense={handleLogReminderAsExpense}
              onUpdateEntry={handleUpdateEntry}
              onDeleteEntry={handleRequestDeleteEntry}
              onClearEntries={handleClearEntries}
              onGoToAddEntry={() => setActiveTab('add_entry')}
              onGoToLoans={() => setActiveTab('loans')}
              onGoToSavings={() => setActiveTab('savings')}
              summary={dashboardSummary}
            />
          )}

          {activeTab === 'add_entry' && (
            <AddEntryView
              cadence={workspace.cadence}
              currency={workspace.currency}
              entries={workspace.entries}
              categories={workspace.categories}
              loans={workspace.loans}
              savingsGoals={workspace.savingsGoals}
              prefill={entryPrefill}
              onConsumePrefill={handleConsumePrefill}
              onAddEntry={handleAddEntry}
              onUpdateEntry={handleUpdateEntry}
              onDeleteEntry={handleRequestDeleteEntry}
              onAddCategory={handleAddCategory}
              onDeleteCategory={handleDeleteCategory}
              onGoToDashboard={() => setActiveTab('dashboard')}
              onGoToLoans={() => setActiveTab('loans')}
            />
          )}

          {activeTab === 'loans' && (
            <LoansView
              currency={workspace.currency}
              cadence={workspace.cadence}
              entries={workspace.entries}
              loans={workspace.loans}
              onAddLoan={handleAddLoan}
              onDeleteLoan={handleRequestDeleteLoan}
              onPayLoan={handlePayLoan}
              proposedLoan={workspace.proposedLoan}
              onChangeProposedLoan={(proposedLoan) =>
                setWorkspace((prev) => ({ ...prev, proposedLoan }))
              }
              summary={summary}
            />
          )}

          {activeTab === 'savings' && (
            <SavingsView
              currency={workspace.currency}
              savingsGoals={workspace.savingsGoals}
              entries={workspace.entries}
              categories={workspace.categories}
              loans={workspace.loans}
              onAddGoal={handleAddSavingsGoal}
              onUpdateGoal={handleUpdateSavingsGoal}
              onDeleteGoal={handleRequestDeleteSavingsGoal}
              onCloseGoal={handleCloseSavingsGoal}
              onAddEntry={handleAddEntry}
              onUpdateEntry={handleUpdateEntry}
              onDeleteEntry={handleRequestDeleteEntry}
            />
          )}

          {activeTab === 'advisor' && (
            <AdvisorView
              userQuestion={workspace.userQuestion}
              onChangeUserQuestion={(userQuestion) =>
                setWorkspace((prev) => ({ ...prev, userQuestion }))
              }
              onRunAnalysis={handleRunAnalysis}
              isLoading={isAnalyzing}
              error={analysisError}
              result={workspace.advisorResult}
              currency={workspace.currency}
              entries={workspace.entries}
              categories={workspace.categories}
              loans={workspace.loans}
              savingsGoals={workspace.savingsGoals}
              onAddEntry={handleAddEntry}
              zardPoints={workspace.zardPoints}
              checkInStreak={effectiveCheckInStreak}
              checkedInToday={checkedInToday}
              equippedAccessoryId={workspace.equippedAccessoryId}
              equippedBackdropId={workspace.equippedBackdropId}
              onOpenPetProfile={() => setPetModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Zard Pet Profile & Mini-Shop Modal */}
      <ZardPetModal
        isOpen={petModalOpen}
        petState={petState}
        onClose={() => setPetModalOpen(false)}
        onDailyCheckIn={handleDailyCheckIn}
        onBuyItem={handleBuyPetItem}
        onToggleEquipItem={handleToggleEquipPetItem}
        onTogglePlacement={handleTogglePetPlacement}
      />

      {/* Store Settings Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        businessName={workspace.businessName}
        currency={workspace.currency}
        theme={theme}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onResetAccount={handleResetAccount}
      />

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-[#1f302b] dark:bg-[#111a18]">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-400">
                <Trash2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="confirm-delete-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  {pendingDelete.type === 'entry'
                    ? 'Delete Transaction?'
                    : pendingDelete.type === 'savings_goal'
                      ? 'Delete Savings Goal?'
                      : 'Remove Loan?'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {pendingDelete.type === 'entry' ? (
                    <>
                      Remove{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {pendingDelete.entry.description}
                      </strong>{' '}
                      ({formatCurrency(pendingDelete.entry.amount, workspace.currency)} ·{' '}
                      {formatCalendarDate(pendingDelete.entry.dateLabel)})?
                    </>
                  ) : pendingDelete.type === 'savings_goal' ? (
                    <>
                      Remove{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {pendingDelete.goal.name}
                      </strong>{' '}
                      ({formatCurrency(pendingDelete.goal.currentAmount, workspace.currency)} /{' '}
                      {formatCurrency(pendingDelete.goal.targetAmount, workspace.currency)})?
                    </>
                  ) : (
                    <>
                      Remove{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {pendingDelete.loan.lenderName}
                      </strong>{' '}
                      ({formatCurrency(pendingDelete.loan.remainingBalance, workspace.currency)} left)?
                    </>
                  )}
                </p>
                {pendingDelete.type === 'loan' && (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Past payment transactions for this loan will remain in your Loan Payment History.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingDelete}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 15-Second Undo Toast */}
      {undoBanner && (
        <div
          role="status"
          aria-live="polite"
          data-testid="undo-toast"
          className="fixed bottom-20 left-4 right-20 z-40 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-900 px-3.5 py-2.5 text-xs text-white shadow-lg sm:right-auto sm:max-w-md lg:bottom-6 lg:left-[280px] dark:border-[#243833] dark:bg-[#15211e]"
        >
          <span className="truncate font-medium">{undoBanner.message}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={handleDismissUndo}
              aria-label="Dismiss undo notice"
              className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Zard Lizard Mascot Chat Bubble (hidden when already on Chat with Zard) */}
      {activeTab !== 'advisor' && (
        <ZardChatWidget
          isOpen={chatOpen}
          onToggleOpen={setChatOpen}
          onAskAdvisor={(q) => requestAdvisorAnalysis(q)}
          onOpenFullAdvice={() => {
            setChatOpen(false);
            setActiveTab('advisor');
          }}
          currency={workspace.currency}
          entries={workspace.entries}
          categories={workspace.categories}
          loans={workspace.loans}
          savingsGoals={workspace.savingsGoals}
          onAddEntry={handleAddEntry}
          showPetOnChatBubble={workspace.showPetOnChatBubble}
          equippedAccessoryId={workspace.equippedAccessoryId}
          equippedBackdropId={workspace.equippedBackdropId}
        />
      )}
    </div>
  );
}

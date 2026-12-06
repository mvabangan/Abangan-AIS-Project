import type {
  AnalyzeRequestPayload,
  BudgetCadence,
  BudgetEntry,
  CalendarReminder,
  CategoryDefinition,
  CurrencyCode,
  LedgerSummary,
  LoanCadence,
  LoanInstallment,
  LoanInstallmentStatus,
  LoanObligation,
  LoanScheduleSummary,
  ProposedLoan,
  ReminderOccurrence,
  ReminderOccurrenceStatus,
  SavingsGoal,
  SavingsWithdrawalDestination,
  TransactionFlow,
} from '../types/advisor.ts';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  PHP: '₱',
  USD: '$',
  KES: 'KSh ',
  INR: '₹',
  NGN: '₦',
};

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MAX_SAVINGS_GOALS = 10;

export const DEFAULT_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'income',
    label: 'Store Sales',
    flow: 'income',
    isBuiltIn: true,
  },
  {
    id: 'inventory',
    label: 'Goods & Supplies',
    flow: 'expense',
    isBuiltIn: true,
    costBucket: 'inventory',
  },
  {
    id: 'operating',
    label: 'Shop Bills',
    flow: 'expense',
    isBuiltIn: true,
    costBucket: 'operating',
  },
  {
    id: 'household',
    label: 'Personal/Family Spending',
    flow: 'expense',
    isBuiltIn: true,
    costBucket: 'household',
  },
  {
    id: 'loan_payment',
    label: 'Loan Payment',
    flow: 'expense',
    isBuiltIn: true,
    costBucket: 'loan_payment',
  },
  {
    id: 'savings_deposit',
    label: 'Savings Deposit',
    flow: 'expense',
    isBuiltIn: true,
    costBucket: 'savings_deposit',
  },
  {
    id: 'savings_withdrawal',
    label: 'Savings Withdrawal',
    flow: 'income',
    isBuiltIn: true,
    costBucket: 'savings_withdrawal',
  },
];

export const SAVINGS_SPEND_CATEGORY_META: CategoryDefinition = {
  id: 'savings_spend',
  label: 'Savings Purchase',
  flow: 'expense',
  isBuiltIn: true,
  costBucket: 'savings_spend',
};

export function mergeSystemCategories(
  categories: CategoryDefinition[],
): CategoryDefinition[] {
  const result = categories
    .filter((cat) => cat.id !== 'savings_spend')
    .map((cat) => {
      const sys = DEFAULT_CATEGORIES.find((d) => d.id === cat.id);
      return sys
        ? { ...cat, flow: sys.flow, isBuiltIn: true, costBucket: sys.costBucket }
        : cat;
    });
  for (const sys of DEFAULT_CATEGORIES) {
    if (!result.some((c) => c.id === sys.id)) {
      result.push({ ...sys });
    }
  }
  return result;
}

export type SavingsTransferKind = 'deposit' | 'withdrawal' | 'spend';

export function isSavingsCategory(
  categoryId: string,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): SavingsTransferKind | null {
  if (categoryId === 'savings_spend') {
    return 'spend';
  }
  const meta = getCategoryMeta(categoryId, categories);
  if (meta.id === 'savings_deposit' || meta.costBucket === 'savings_deposit') {
    return 'deposit';
  }
  if (meta.id === 'savings_spend' || meta.costBucket === 'savings_spend') {
    return 'spend';
  }
  if (meta.id === 'savings_withdrawal' || meta.costBucket === 'savings_withdrawal') {
    return 'withdrawal';
  }
  return null;
}

export function getSavingsEntryKind(
  entry: Pick<BudgetEntry, 'category' | 'savingsDestination'>,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): SavingsTransferKind | null {
  const kind = isSavingsCategory(entry.category, categories);
  if (kind === 'withdrawal' && entry.savingsDestination === 'spend_from_savings') {
    return 'spend';
  }
  return kind;
}

export function getCategoryMeta(
  categoryId: string,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): CategoryDefinition {
  if (categoryId === 'savings_spend') {
    return SAVINGS_SPEND_CATEGORY_META;
  }
  const found =
    categories.find((c) => c.id === categoryId) ??
    DEFAULT_CATEGORIES.find((c) => c.id === categoryId);
  if (found) return found;
  return {
    id: categoryId,
    label: categoryId,
    flow: 'expense',
    isBuiltIn: false,
    costBucket: 'operating',
  };
}

export function getCategoryFlow(
  categoryId: string,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): TransactionFlow {
  return getCategoryMeta(categoryId, categories).flow;
}

export function canDeleteCategory(
  categoryId: string,
  entries: BudgetEntry[],
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): { allowed: boolean; usageCount: number; reason?: string } {
  const cat = getCategoryMeta(categoryId, categories);
  const usageCount = entries.filter((e) => e.category === categoryId).length;

  if (usageCount > 0) {
    const noun = usageCount === 1 ? 'transaction' : 'transactions';
    return {
      allowed: false,
      usageCount,
      reason: `Cannot delete "${cat.label}" because it is currently used by ${usageCount} ${noun} in your log. Remove or update those entries first.`,
    };
  }

  if (cat.isBuiltIn) {
    return {
      allowed: false,
      usageCount: 0,
      reason: `"${cat.label}" is a built-in default category and cannot be removed.`,
    };
  }

  return { allowed: true, usageCount: 0 };
}

export function validateNewCategoryLabel(
  label: string,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): { valid: boolean; trimmed: string; error?: string } {
  const trimmed = (label ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      trimmed: '',
      error: 'Please enter a category name.',
    };
  }
  const normalized = trimmed.toLowerCase();
  const existing = categories.find(
    (c) => c.label.trim().toLowerCase() === normalized,
  );
  if (existing) {
    return {
      valid: false,
      trimmed,
      error: `A category named "${existing.label}" already exists. Category names must be unique across both Money In and Money Out.`,
    };
  }
  return { valid: true, trimmed };
}

export function getTodayIsoDate(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function offsetIsoDate(offsetDays: number, base = new Date()): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays);
  return getTodayIsoDate(d);
}

export function offsetIsoDateFrom(isoDate: string, offsetDays: number): string {
  if (!isIsoDateString(isoDate)) {
    return offsetIsoDate(offsetDays);
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d + offsetDays);
  return getTodayIsoDate(dateObj);
}

export function addMonthsToIsoDate(isoDate: string, monthsToAdd: number): string {
  if (!isIsoDateString(isoDate)) {
    return offsetIsoDate(monthsToAdd * 30);
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const targetMonthZeroBased = (m - 1) + monthsToAdd;
  const targetYear = y + Math.floor(targetMonthZeroBased / 12);
  const normalizedMonth = ((targetMonthZeroBased % 12) + 12) % 12;
  const daysInTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, daysInTargetMonth);
  return getTodayIsoDate(new Date(targetYear, normalizedMonth, clampedDay));
}

export function isIsoDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

export function formatCalendarDate(value: string): string {
  const trimmed = (value ?? '').trim();
  if (!isIsoDateString(trimmed)) {
    return trimmed || '—';
  }
  const [y, m, d] = trimmed.split('-').map(Number);
  const monthName = MONTH_NAMES[m - 1];
  if (!monthName || !y || !d) return trimmed;
  return `${monthName} ${d}, ${y}`;
}

export interface PeriodDateRange {
  startIso: string;
  endIso: string;
  label: string;
}

export function getPeriodDateRange(
  cadence: BudgetCadence,
  anchorDateIso: string,
): PeriodDateRange {
  const safeAnchor = isIsoDateString(anchorDateIso)
    ? anchorDateIso.trim()
    : getTodayIsoDate();

  if (cadence === 'all_time') {
    return {
      startIso: '',
      endIso: safeAnchor,
      label: `Up to ${formatCalendarDate(safeAnchor)}`,
    };
  }

  if (cadence === 'daily') {
    return {
      startIso: safeAnchor,
      endIso: safeAnchor,
      label: formatCalendarDate(safeAnchor),
    };
  }

  const startIso = offsetIsoDateFrom(safeAnchor, -6);
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey] = safeAnchor.split('-').map(Number);
  const startMonth = MONTH_NAMES[sm - 1] ?? '';

  const label =
    sy === ey && startMonth
      ? `${startMonth} ${sd} – ${formatCalendarDate(safeAnchor)}`
      : `${formatCalendarDate(startIso)} – ${formatCalendarDate(safeAnchor)}`;

  return {
    startIso,
    endIso: safeAnchor,
    label,
  };
}

export function filterEntriesForPeriod(
  entries: BudgetEntry[],
  cadence: BudgetCadence,
  anchorDateIso: string,
): BudgetEntry[] {
  const { startIso, endIso } = getPeriodDateRange(cadence, anchorDateIso);
  return entries.filter((entry) => {
    const d = (entry.dateLabel ?? '').trim();
    if (!isIsoDateString(d)) return false;
    if (cadence === 'all_time') {
      return d <= endIso;
    }
    return d >= startIso && d <= endIso;
  });
}

export function formatMonthYear(year: number, monthIndex: number): string {
  const name = FULL_MONTH_NAMES[monthIndex] ?? '';
  return `${name} ${year}`.trim();
}

export interface CalendarCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function getMonthCalendarGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDayOfMonth = new Date(year, monthIndex, 1);
  const startWeekday = firstDayOfMonth.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells: CalendarCell[] = [];

  // Leading days from previous month
  for (let i = startWeekday - 1; i >= 0; i--) {
    const d = new Date(year, monthIndex, -i);
    cells.push({
      isoDate: getTodayIsoDate(d),
      dayNumber: d.getDate(),
      inCurrentMonth: false,
    });
  }

  // Days in target month
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIndex, day);
    cells.push({
      isoDate: getTodayIsoDate(d),
      dayNumber: day,
      inCurrentMonth: true,
    });
  }

  // Trailing days to complete 5 or 6 full rows (multiple of 7)
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const trailingCount = 7 - remainder;
    for (let day = 1; day <= trailingCount; day++) {
      const d = new Date(year, monthIndex + 1, day);
      cells.push({
        isoDate: getTodayIsoDate(d),
        dayNumber: day,
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

export interface DayCategoryTotal {
  categoryId: string;
  label: string;
  flow: TransactionFlow;
  total: number;
}

export interface DayBreakdown {
  dateIso: string;
  incomeTotal: number;
  expenseTotal: number;
  netTotal: number;
  entries: BudgetEntry[];
  categoryTotals: DayCategoryTotal[];
  note: string;
}

export function getDayBreakdown(
  dateIso: string,
  entries: BudgetEntry[],
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
  dailyNotes: Record<string, string> = {},
): DayBreakdown {
  const dayEntries = entries.filter((e) => e.dateLabel === dateIso);
  let incomeTotal = 0;
  let expenseTotal = 0;
  const byCategory = new Map<string, number>();

  for (const entry of dayEntries) {
    const amount = Math.max(0, Number(entry.amount) || 0);
    const savingsKind = getSavingsEntryKind(entry, categories);
    if (savingsKind === 'spend') {
      continue;
    }
    const meta = getCategoryMeta(entry.category, categories);
    if (meta.flow === 'income') {
      incomeTotal += amount;
    } else {
      expenseTotal += amount;
    }
    byCategory.set(entry.category, round2((byCategory.get(entry.category) ?? 0) + amount));
  }

  const categoryTotals: DayCategoryTotal[] = Array.from(byCategory.entries()).map(
    ([categoryId, total]) => {
      const meta = getCategoryMeta(categoryId, categories);
      return {
        categoryId,
        label: meta.label,
        flow: meta.flow,
        total,
      };
    },
  );

  return {
    dateIso,
    incomeTotal: round2(incomeTotal),
    expenseTotal: round2(expenseTotal),
    netTotal: round2(incomeTotal - expenseTotal),
    entries: dayEntries,
    categoryTotals,
    note: (dailyNotes[dateIso] ?? '').trim(),
  };
}

export function getDaysUntilDue(
  dueDateIso?: string,
  referenceDateIso = getTodayIsoDate(),
): number | null {
  if (!dueDateIso || !isIsoDateString(dueDateIso) || !isIsoDateString(referenceDateIso)) {
    return null;
  }
  const [dy, dm, dd] = dueDateIso.split('-').map(Number);
  const [ry, rm, rd] = referenceDateIso.split('-').map(Number);
  const dueUtc = Date.UTC(dy, dm - 1, dd);
  const refUtc = Date.UTC(ry, rm - 1, rd);
  return Math.round((dueUtc - refUtc) / (1000 * 60 * 60 * 24));
}

export interface DueLoanAlert {
  loan: LoanObligation;
  daysUntilDue: number;
  urgencyLabel: string;
}

export function getDueLoansAlertList(
  loans: LoanObligation[],
  referenceDateIso = getTodayIsoDate(),
): DueLoanAlert[] {
  const alerts: DueLoanAlert[] = [];
  for (const loan of loans) {
    if ((Number(loan.remainingBalance) || 0) <= 0) continue;
    const diff = getDaysUntilDue(loan.nextDueDate, referenceDateIso);
    if (diff === null || diff > 3) continue;

    let urgencyLabel = '';
    if (diff < 0) {
      const overdueDays = Math.abs(diff);
      urgencyLabel =
        overdueDays === 1 ? 'Overdue by 1 day' : `Overdue by ${overdueDays} days`;
    } else if (diff === 0) {
      urgencyLabel = 'Due today';
    } else if (diff === 1) {
      urgencyLabel = 'Due tomorrow';
    } else {
      urgencyLabel = `Due in ${diff} days`;
    }

    alerts.push({ loan, daysUntilDue: diff, urgencyLabel });
  }

  return alerts.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

export function formatFriendlyAdvisorError(
  rawMessage: string,
  status?: number,
): string {
  const lower = (rawMessage || '').toLowerCase();
  if (
    status === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return 'Zard is taking a short breather because the daily limit or rate limit was reached. Please wait a moment and try again.';
  }
  if (
    status === 503 ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand')
  ) {
    return 'Zard is busy right now due to high demand. Please try again in a few seconds.';
  }
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid')
  ) {
    return 'Unable to connect to the AI advisor. Please check that your Gemini API key is active in Settings > Secrets.';
  }
  if (rawMessage && !rawMessage.trim().startsWith('{')) {
    return rawMessage;
  }
  return 'Something went wrong while checking your numbers. Please try again.';
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? '$';
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const absFormatted = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${symbol}${absFormatted}`;
}

export function normalizeLoanPaymentToCadence(
  loan: LoanObligation,
  targetCadence: BudgetCadence,
): number {
  const effectiveTarget: 'daily' | 'weekly' =
    targetCadence === 'daily' ? 'daily' : 'weekly';
  const amt = Math.max(0, Number(loan.paymentPerPeriod) || 0);
  if (loan.cadence === effectiveTarget) return amt;
  if (loan.cadence === 'daily') {
    return effectiveTarget === 'weekly' ? round2(amt * 7) : amt;
  }
  if (loan.cadence === 'weekly') {
    return effectiveTarget === 'daily' ? round2(amt / 7) : amt;
  }
  // Monthly loan normalized to daily (~30 days/month) or weekly (~7/30 of monthly)
  if (effectiveTarget === 'daily') {
    return round2(amt / 30);
  }
  return round2((amt * 7) / 30);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getLoanInstallmentCount(
  cadence: LoanCadence,
  termMonths?: number,
  initialBalance?: number,
  paymentPerPeriod?: number,
): number {
  const safeTerm = Number(termMonths) || 0;
  if (safeTerm > 0) {
    if (cadence === 'monthly') {
      return Math.max(1, Math.round(safeTerm));
    }
    if (cadence === 'weekly') {
      return Math.max(1, Math.round((safeTerm * 52) / 12));
    }
    return Math.max(1, Math.round(safeTerm * 30));
  }

  const bal = Math.max(0, Number(initialBalance) || 0);
  const pay = Math.max(0, Number(paymentPerPeriod) || 0);
  if (bal > 0 && pay > 0) {
    return Math.max(1, Math.ceil(bal / pay));
  }
  return 1;
}

export function getInstallmentDueDate(
  startDueDate: string,
  cadence: LoanCadence,
  zeroBasedIndex: number,
): string {
  if (zeroBasedIndex <= 0) return startDueDate;
  if (cadence === 'monthly') {
    return addMonthsToIsoDate(startDueDate, zeroBasedIndex);
  }
  if (cadence === 'weekly') {
    return offsetIsoDateFrom(startDueDate, zeroBasedIndex * 7);
  }
  return offsetIsoDateFrom(startDueDate, zeroBasedIndex);
}

export function buildLoanSchedule(
  loan: LoanObligation,
  entries: BudgetEntry[] = [],
  referenceDateIso = getTodayIsoDate(),
): LoanScheduleSummary {
  const payment = Math.max(0, Number(loan.paymentPerPeriod) || 0);
  const anchorStart =
    (loan.startDueDate && isIsoDateString(loan.startDueDate)
      ? loan.startDueDate
      : loan.nextDueDate && isIsoDateString(loan.nextDueDate)
        ? loan.nextDueDate
        : referenceDateIso) || referenceDateIso;

  const totalPaid = round2(
    entries.reduce((sum, entry) => {
      if (entry.category === 'loan_payment' && entry.loanId === loan.id) {
        return sum + Math.max(0, Number(entry.amount) || 0);
      }
      return sum;
    }, 0),
  );

  const hasExplicitTerm = (Number(loan.termMonths) || 0) > 0;
  const fallbackBase =
    typeof loan.initialBalance === 'number' && Number.isFinite(loan.initialBalance)
      ? Math.max(0, loan.initialBalance)
      : Math.max(0, Number(loan.remainingBalance) || 0);

  const count = getLoanInstallmentCount(
    loan.cadence,
    loan.termMonths,
    fallbackBase,
    payment,
  );

  const rawInstallments: Array<{ periodNumber: number; dueDate: string; scheduledAmount: number }> = [];
  let runningScheduled = 0;

  for (let i = 0; i < count; i++) {
    let scheduledAmount = payment;
    if (!hasExplicitTerm && fallbackBase > 0 && payment > 0) {
      const remainingToSchedule = round2(Math.max(0, fallbackBase - runningScheduled));
      if (remainingToSchedule <= 0) break;
      scheduledAmount = round2(Math.min(payment, remainingToSchedule));
    }
    runningScheduled = round2(runningScheduled + scheduledAmount);
    rawInstallments.push({
      periodNumber: i + 1,
      dueDate: getInstallmentDueDate(anchorStart, loan.cadence, i),
      scheduledAmount,
    });
  }

  const totalScheduled = round2(
    rawInstallments.reduce((sum, item) => sum + item.scheduledAmount, 0),
  );
  const totalLoan = round2(
    fallbackBase > 0 ? fallbackBase : totalScheduled,
  );
  const remainingBalance = Math.max(0, round2(totalLoan - totalPaid));

  let pool = totalPaid;
  const installments: LoanInstallment[] = rawInstallments.map((item) => {
    const amountPaid = round2(Math.min(item.scheduledAmount, pool));
    pool = round2(Math.max(0, pool - amountPaid));
    const shortfall = round2(Math.max(0, item.scheduledAmount - amountPaid));

    let status: LoanInstallmentStatus = 'upcoming';
    if (shortfall <= 0.005 || remainingBalance <= 0) {
      status = 'paid';
    } else if (item.dueDate < referenceDateIso) {
      status = 'overdue';
    } else {
      status = 'upcoming';
    }

    return {
      periodNumber: item.periodNumber,
      dueDate: item.dueDate,
      scheduledAmount: item.scheduledAmount,
      amountPaid,
      shortfall: status === 'paid' ? 0 : shortfall,
      status,
    };
  });

  const paidInstallmentsCount = installments.filter((i) => i.status === 'paid').length;
  const overdueInstallmentsCount = installments.filter((i) => i.status === 'overdue').length;
  const firstUnpaid = installments.find((i) => i.status !== 'paid');

  return {
    totalLoan,
    remainingBalance,
    totalPaid,
    totalScheduled,
    paidInstallmentsCount,
    overdueInstallmentsCount,
    nextUnpaidDueDate: remainingBalance > 0 ? firstUnpaid?.dueDate : undefined,
    installments,
  };
}

export function syncLoansWithEntries(
  loans: LoanObligation[],
  entries: BudgetEntry[],
  referenceDateIso = getTodayIsoDate(),
): LoanObligation[] {
  return loans.map((loan) => {
    const startDueDate =
      loan.startDueDate && isIsoDateString(loan.startDueDate)
        ? loan.startDueDate
        : loan.nextDueDate && isIsoDateString(loan.nextDueDate)
          ? loan.nextDueDate
          : undefined;

    const base =
      typeof loan.initialBalance === 'number' && Number.isFinite(loan.initialBalance)
        ? Math.max(0, loan.initialBalance)
        : Math.max(0, Number(loan.remainingBalance) || 0);

    const normalizedLoan: LoanObligation = {
      ...loan,
      initialBalance: round2(base),
      startDueDate,
    };

    const schedule = buildLoanSchedule(normalizedLoan, entries, referenceDateIso);
    const nextDueDate =
      schedule.remainingBalance > 0 && schedule.nextUnpaidDueDate
        ? schedule.nextUnpaidDueDate
        : normalizedLoan.nextDueDate;

    return {
      ...normalizedLoan,
      initialBalance: round2(schedule.totalLoan),
      remainingBalance: schedule.remainingBalance,
      nextDueDate,
    };
  });
}

export function getLinkedNetForSavingsGoal(
  goalId: string,
  entries: BudgetEntry[],
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): number {
  let net = 0;
  for (const entry of entries) {
    if (entry.savingsGoalId !== goalId) continue;
    const amount = Math.max(0, Number(entry.amount) || 0);
    const kind = getSavingsEntryKind(entry, categories);
    if (kind === 'deposit') {
      net += amount;
    } else if (kind === 'withdrawal' || kind === 'spend') {
      net -= amount;
    }
  }
  return round2(net);
}

export function syncSavingsGoalsWithEntries(
  goals: SavingsGoal[],
  entries: BudgetEntry[],
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): SavingsGoal[] {
  return goals.map((goal) => {
    const base =
      typeof goal.initialAmount === 'number' && Number.isFinite(goal.initialAmount)
        ? goal.initialAmount
        : Math.max(0, Number(goal.currentAmount) || 0);
    const linkedNet = getLinkedNetForSavingsGoal(goal.id, entries, categories);
    const currentAmount = Math.max(0, round2(base + linkedNet));
    return {
      ...goal,
      initialAmount: round2(base),
      currentAmount,
    };
  });
}

export function isSavingsGoalClosed(goal: Pick<SavingsGoal, 'status'>): boolean {
  return goal.status === 'closed';
}

export function getActiveSavingsGoals(goals: SavingsGoal[]): SavingsGoal[] {
  return goals.filter((goal) => !isSavingsGoalClosed(goal));
}

export function getClosedSavingsGoals(goals: SavingsGoal[]): SavingsGoal[] {
  return goals.filter((goal) => isSavingsGoalClosed(goal));
}

export function canCloseSavingsGoal(
  goal: Pick<SavingsGoal, 'targetAmount' | 'currentAmount' | 'status'>,
): boolean {
  if (isSavingsGoalClosed(goal)) return false;
  const target = round2(Math.max(0, Number(goal.targetAmount) || 0));
  const saved = round2(Math.max(0, Number(goal.currentAmount) || 0));
  return target > 0 && saved >= target;
}

export interface GoalBalancePreview {
  mode: 'deposit' | 'withdraw';
  transferAmount: number;
  moneyLeftOverBefore: number;
  moneyLeftOverAfter: number;
  goalSavedBefore: number;
  goalSavedAfter: number;
  goalTarget: number;
  goalPercentAfter: number;
  exceedsAvailable: boolean;
}

export function buildGoalBalancePreview(params: {
  mode: 'deposit' | 'withdraw';
  amount: number;
  availableMoneyLeftOver: number;
  currentGoalSaved: number;
  goalTarget: number;
}): GoalBalancePreview {
  const safeAmount =
    Number.isFinite(params.amount) && params.amount > 0 ? round2(params.amount) : 0;
  const moneyBefore = round2(params.availableMoneyLeftOver);
  const savedBefore = round2(Math.max(0, params.currentGoalSaved));
  const target = round2(Math.max(0, params.goalTarget));

  const moneyAfter =
    params.mode === 'deposit'
      ? round2(moneyBefore - safeAmount)
      : round2(moneyBefore + safeAmount);

  const savedAfter =
    params.mode === 'deposit'
      ? round2(savedBefore + safeAmount)
      : round2(Math.max(0, savedBefore - safeAmount));

  const goalPercentAfter =
    target > 0 ? Math.min(100, Math.round((savedAfter / target) * 100)) : 0;

  const exceedsAvailable =
    safeAmount > 0 &&
    (params.mode === 'deposit'
      ? moneyBefore <= 0 || safeAmount > moneyBefore
      : savedBefore <= 0 || safeAmount > savedBefore);

  return {
    mode: params.mode,
    transferAmount: safeAmount,
    moneyLeftOverBefore: moneyBefore,
    moneyLeftOverAfter: moneyAfter,
    goalSavedBefore: savedBefore,
    goalSavedAfter: savedAfter,
    goalTarget: target,
    goalPercentAfter,
    exceedsAvailable,
  };
}

export interface SavingsSummary {
  goalCount: number;
  closedCount: number;
  maxGoals: number;
  totalSaved: number;
  totalTarget: number;
  percentComplete: number;
}

export function getSavingsSummary(goals: SavingsGoal[]): SavingsSummary {
  const activeGoals = getActiveSavingsGoals(goals);
  const closedCount = goals.length - activeGoals.length;
  const totalSaved = round2(
    activeGoals.reduce((sum, g) => sum + Math.max(0, Number(g.currentAmount) || 0), 0),
  );
  const totalTarget = round2(
    activeGoals.reduce((sum, g) => sum + Math.max(0, Number(g.targetAmount) || 0), 0),
  );
  const percentComplete =
    totalTarget > 0
      ? Math.min(100, Math.round((totalSaved / totalTarget) * 100))
      : 0;
  return {
    goalCount: activeGoals.length,
    closedCount,
    maxGoals: MAX_SAVINGS_GOALS,
    totalSaved,
    totalTarget,
    percentComplete,
  };
}

export function getFriendlyPeriodStatusText(
  summary: LedgerSummary,
  cadence: BudgetCadence,
  periodEntryCount: number,
): string {
  const scope =
    cadence === 'all_time'
      ? 'up to this date'
      : cadence === 'daily'
        ? 'for this date'
        : 'for this week';

  if (periodEntryCount === 0 || summary.dataCompleteness === 'insufficient') {
    return `No entries logged ${scope}`;
  }

  const hasIncome =
    summary.totalIncome > 0 || summary.savingsWithdrawalsFromLedger > 0;
  const hasAnyExpense =
    summary.inventoryCosts > 0 ||
    summary.operatingExpenses > 0 ||
    summary.householdDraw > 0 ||
    summary.loanPaymentsFromLedger > 0 ||
    summary.savingsDepositsFromLedger > 0;

  if (!hasIncome && !hasAnyExpense && summary.savingsSpendFromLedger > 0) {
    return `Paid from savings ${scope}`;
  }

  if (!hasIncome && hasAnyExpense) {
    return `No sales logged ${scope}`;
  }

  if (hasIncome && !hasAnyExpense) {
    return `No expenses logged ${scope}`;
  }

  if (
    hasIncome &&
    summary.inventoryCosts === 0 &&
    summary.operatingExpenses === 0 &&
    summary.householdDraw === 0 &&
    summary.savingsDepositsFromLedger === 0
  ) {
    return `No shop expenses logged ${scope}`;
  }

  return 'Sales & expenses logged';
}

export interface SummarySparklines {
  dates: string[];
  sales: number[];
  expenses: number[];
  loanPayments: number[];
  surplus: number[];
}

export function buildSummarySparklines(
  entries: BudgetEntry[],
  anchorDateIso: string,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
  days = 7,
): SummarySparklines {
  const safeAnchor = isIsoDateString(anchorDateIso)
    ? anchorDateIso.trim()
    : getTodayIsoDate();
  const safeDays = Math.max(2, Math.round(days));

  const dates: string[] = [];
  const salesByDate = new Map<string, number>();
  const expensesByDate = new Map<string, number>();
  const loanPaymentsByDate = new Map<string, number>();
  const savingsNetByDate = new Map<string, number>();

  for (let i = safeDays - 1; i >= 0; i--) {
    const iso = offsetIsoDateFrom(safeAnchor, -i);
    dates.push(iso);
    salesByDate.set(iso, 0);
    expensesByDate.set(iso, 0);
    loanPaymentsByDate.set(iso, 0);
    savingsNetByDate.set(iso, 0);
  }

  for (const entry of entries) {
    const iso = (entry.dateLabel ?? '').trim();
    if (!salesByDate.has(iso)) continue;
    const amount = Math.max(0, Number(entry.amount) || 0);
    const meta = getCategoryMeta(entry.category, categories);
    const savingsKind = getSavingsEntryKind(entry, categories);
    if (savingsKind === 'spend') {
      continue;
    } else if (savingsKind === 'deposit') {
      savingsNetByDate.set(iso, round2((savingsNetByDate.get(iso) ?? 0) - amount));
    } else if (savingsKind === 'withdrawal') {
      savingsNetByDate.set(iso, round2((savingsNetByDate.get(iso) ?? 0) + amount));
    } else if (meta.flow === 'income') {
      salesByDate.set(iso, round2((salesByDate.get(iso) ?? 0) + amount));
    } else {
      const bucket = meta.costBucket ?? (entry.category as string);
      if (bucket === 'loan_payment') {
        loanPaymentsByDate.set(iso, round2((loanPaymentsByDate.get(iso) ?? 0) + amount));
      } else {
        expensesByDate.set(iso, round2((expensesByDate.get(iso) ?? 0) + amount));
      }
    }
  }

  const sales = dates.map((d) => salesByDate.get(d) ?? 0);
  const expenses = dates.map((d) => expensesByDate.get(d) ?? 0);
  const loanPayments = dates.map((d) => loanPaymentsByDate.get(d) ?? 0);
  const surplus = dates.map((d, idx) =>
    round2(
      sales[idx] -
        expenses[idx] -
        loanPayments[idx] +
        (savingsNetByDate.get(d) ?? 0),
    ),
  );

  return {
    dates,
    sales,
    expenses,
    loanPayments,
    surplus,
  };
}

export function hasProposedLoanInput(proposedLoan?: ProposedLoan | null): boolean {
  if (!proposedLoan) return false;
  return (
    (Number(proposedLoan.principalAmount) || 0) > 0 ||
    (Number(proposedLoan.paymentPerPeriod) || 0) > 0
  );
}

export function calculateLedgerSummary(
  entries: BudgetEntry[],
  loans: LoanObligation[],
  proposedLoan: ProposedLoan,
  cadence: BudgetCadence,
  rawNotes = '',
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
  options?: { useRecordedLoansOnly?: boolean },
): LedgerSummary {
  let totalIncome = 0;
  let inventoryCosts = 0;
  let operatingExpenses = 0;
  let householdDraw = 0;
  let loanPaymentsFromLedger = 0;
  let savingsDepositsFromLedger = 0;
  let savingsWithdrawalsFromLedger = 0;
  let savingsSpendFromLedger = 0;

  for (const entry of entries) {
    const amount = Math.max(0, Number(entry.amount) || 0);
    const meta = getCategoryMeta(entry.category, categories);
    const savingsKind = getSavingsEntryKind(entry, categories);
    if (savingsKind === 'spend') {
      savingsSpendFromLedger += amount;
    } else if (savingsKind === 'withdrawal') {
      savingsWithdrawalsFromLedger += amount;
    } else if (savingsKind === 'deposit') {
      savingsDepositsFromLedger += amount;
    } else if (meta.flow === 'income') {
      totalIncome += amount;
    } else {
      const bucket = meta.costBucket ?? (entry.category as string);
      switch (bucket) {
        case 'inventory':
          inventoryCosts += amount;
          break;
        case 'household':
          householdDraw += amount;
          break;
        case 'loan_payment':
          loanPaymentsFromLedger += amount;
          break;
        default:
          operatingExpenses += amount;
          break;
      }
    }
  }

  const scheduledLoanObligations = loans
    .filter((loan) => (Number(loan.remainingBalance) || 0) > 0)
    .reduce((acc, loan) => acc + normalizeLoanPaymentToCadence(loan, cadence), 0);

  // For strict date/period Dashboard summaries, only count recorded loan_payment transactions.
  // For loan affordability & advisor checks, fall back to scheduled loan obligations if none logged yet.
  const existingLoanPayments = options?.useRecordedLoansOnly
    ? loanPaymentsFromLedger
    : loanPaymentsFromLedger > 0
      ? loanPaymentsFromLedger
      : scheduledLoanObligations;

  const netBusinessOperatingCashFlow = totalIncome - inventoryCosts - operatingExpenses;
  const netSurplusAfterHouseholdAndLoans =
    totalIncome -
    inventoryCosts -
    operatingExpenses -
    householdDraw -
    existingLoanPayments -
    savingsDepositsFromLedger +
    savingsWithdrawalsFromLedger;

  const debtToIncomePercent =
    totalIncome > 0
      ? round2((existingLoanPayments / totalIncome) * 100)
      : existingLoanPayments > 0
        ? 100
        : 0;

  const debtServiceToOperatingCashFlowPercent =
    netBusinessOperatingCashFlow > 0
      ? round2((existingLoanPayments / netBusinessOperatingCashFlow) * 100)
      : existingLoanPayments > 0
        ? 100
        : 0;

  const bufferMultiplier = cadence === 'daily' ? 14 : 4;
  const essentialPeriodOutflow =
    inventoryCosts + operatingExpenses + existingLoanPayments;
  const recommendedEmergencyBufferTarget = round2(
    essentialPeriodOutflow * bufferMultiplier,
  );

  const proposedPayment =
    (Number(proposedLoan.paymentPerPeriod) || 0) > 0
      ? Math.max(0, Number(proposedLoan.paymentPerPeriod) || 0)
      : 0;
  const projectedLoanPaymentsWithNew = round2(existingLoanPayments + proposedPayment);
  const projectedDebtToIncomePercent =
    totalIncome > 0
      ? round2((projectedLoanPaymentsWithNew / totalIncome) * 100)
      : projectedLoanPaymentsWithNew > 0
        ? 100
        : 0;
  const projectedSurplusWithNewLoan = round2(
    netSurplusAfterHouseholdAndLoans - proposedPayment,
  );

  const missingDataNotes: string[] = [];
  if (entries.length === 0 && rawNotes.trim().length === 0) {
    missingDataNotes.push('No sales or expense entries have been added yet.');
  } else {
    if (totalIncome === 0) {
      missingDataNotes.push('No store sales have been logged for this period yet.');
    }
    if (inventoryCosts === 0 && operatingExpenses === 0) {
      missingDataNotes.push(
        cadence === 'all_time'
          ? 'No supplies or shop bills logged up to this date yet.'
          : cadence === 'daily'
            ? 'No supplies or shop bills logged for this date yet.'
            : 'No supplies or shop bills logged for this week yet.',
      );
    }
    if (householdDraw === 0) {
      missingDataNotes.push(
        'No personal or family spending logged—skip if none was taken from the till.',
      );
    }
    if (
      !options?.useRecordedLoansOnly &&
      loanPaymentsFromLedger > 0 &&
      scheduledLoanObligations > 0 &&
      Math.abs(loanPaymentsFromLedger - scheduledLoanObligations) > 0.01
    ) {
      missingDataNotes.push(
        `Your recorded loan payments (${round2(loanPaymentsFromLedger)}) differ from your listed loan schedule (${round2(scheduledLoanObligations)}); using your recorded payments.`,
      );
    }
  }

  let dataCompleteness: LedgerSummary['dataCompleteness'] = 'complete';
  if (entries.length === 0 && rawNotes.trim().length === 0) {
    dataCompleteness = 'insufficient';
  } else if (totalIncome === 0 || (inventoryCosts === 0 && operatingExpenses === 0)) {
    dataCompleteness = 'partial';
  } else if (missingDataNotes.length > 0) {
    dataCompleteness = 'partial';
  }

  let safeBorrowingStatus: LedgerSummary['safeBorrowingStatus'] = 'healthy';
  if (totalIncome === 0) {
    safeBorrowingStatus = 'insufficient_data';
  } else if (
    projectedSurplusWithNewLoan < 0 ||
    projectedDebtToIncomePercent > 25 ||
    (netBusinessOperatingCashFlow > 0 &&
      projectedLoanPaymentsWithNew / netBusinessOperatingCashFlow > 0.4)
  ) {
    safeBorrowingStatus = 'strained';
  } else if (projectedDebtToIncomePercent > 15 || projectedSurplusWithNewLoan === 0) {
    safeBorrowingStatus = 'caution';
  }

  return {
    totalIncome: round2(totalIncome),
    inventoryCosts: round2(inventoryCosts),
    operatingExpenses: round2(operatingExpenses),
    householdDraw: round2(householdDraw),
    loanPaymentsFromLedger: round2(loanPaymentsFromLedger),
    savingsDepositsFromLedger: round2(savingsDepositsFromLedger),
    savingsWithdrawalsFromLedger: round2(savingsWithdrawalsFromLedger),
    savingsSpendFromLedger: round2(savingsSpendFromLedger),
    scheduledLoanObligations: round2(scheduledLoanObligations),
    existingLoanPayments: round2(existingLoanPayments),
    netBusinessOperatingCashFlow: round2(netBusinessOperatingCashFlow),
    netSurplusAfterHouseholdAndLoans: round2(netSurplusAfterHouseholdAndLoans),
    debtToIncomePercent,
    debtServiceToOperatingCashFlowPercent,
    recommendedEmergencyBufferTarget,
    projectedLoanPaymentsWithNew,
    projectedDebtToIncomePercent,
    projectedSurplusWithNewLoan,
    safeBorrowingStatus,
    dataCompleteness,
    missingDataNotes,
  };
}

export function validateAdvisorRequest(
  payload: Partial<AnalyzeRequestPayload>,
): { valid: boolean; error?: string } {
  const hasEntries = Array.isArray(payload.entries) && payload.entries.length > 0;
  const hasNotes = typeof payload.rawNotes === 'string' && payload.rawNotes.trim().length > 0;
  const hasDailyNotes =
    payload.dailyNotes !== undefined &&
    Object.values(payload.dailyNotes).some((n) => typeof n === 'string' && n.trim().length > 0);
  const hasQuestion =
    typeof payload.userQuestion === 'string' && payload.userQuestion.trim().length > 0;
  const hasLoans = Array.isArray(payload.loans) && payload.loans.length > 0;
  const hasSavingsGoals =
    Array.isArray(payload.savingsGoals) && payload.savingsGoals.length > 0;
  const hasProposedLoan = hasProposedLoanInput(payload.proposedLoan);

  if (
    !hasEntries &&
    !hasNotes &&
    !hasDailyNotes &&
    !hasQuestion &&
    !hasLoans &&
    !hasSavingsGoals &&
    !hasProposedLoan
  ) {
    return {
      valid: false,
      error:
        'Please add at least one sale or expense, write a note, or ask a money question first.',
    };
  }

  return { valid: true };
}

export function isGeneralCapabilityQuestion(question?: string): boolean {
  const q = (question ?? '').trim().toLowerCase();
  if (!q) return false;

  if (
    /\b(my\s+(cash|money|balance|sales|expenses|income|loan|loans|debt|savings|goal|goals|numbers|budget|profit)|left\s*over|afford|how\s+much|check[\s-]?up|store\s+health|evaluate\s+my)\b/i.test(
      q,
    )
  ) {
    return false;
  }

  return (
    /\b(what|how)\s+(can|could|do)\s+(you|zard)\s+(help|advise|do|assist|offer|explain|track|guide)\b/i.test(
      q,
    ) ||
    /\bwhat\s+(kind|sort|types?)\s+of\s+(money\s+)?(advice|help|things|questions)\b/i.test(
      q,
    ) ||
    /\b(what\s+is\s+zard|who\s+are\s+you|how\s+does\s+zard\s+work)\b/i.test(q)
  );
}

export interface MoneyBreakdownSlice {
  id: string;
  label: string;
  amount: number;
  percent: number;
  barColorClass: string;
  strokeHex: string;
}

const CUSTOM_SLICE_PALETTE: Array<{ barColorClass: string; strokeHex: string }> = [
  { barColorClass: 'bg-cyan-600 dark:bg-cyan-500', strokeHex: '#0891B2' },
  { barColorClass: 'bg-indigo-600 dark:bg-indigo-500', strokeHex: '#4F46E5' },
  { barColorClass: 'bg-violet-600 dark:bg-violet-500', strokeHex: '#7C3AED' },
  { barColorClass: 'bg-sky-600 dark:bg-sky-500', strokeHex: '#0284C7' },
  { barColorClass: 'bg-orange-600 dark:bg-orange-500', strokeHex: '#EA580C' },
];

function getSliceVisual(
  id: string,
  costBucket: string | undefined,
  customIndex: number,
): { barColorClass: string; strokeHex: string } {
  if (id === 'surplus') {
    return {
      barColorClass: 'bg-teal-700 dark:bg-emerald-500',
      strokeHex: '#0F766E',
    };
  }
  if (id === 'others') {
    return {
      barColorClass: 'bg-slate-400 dark:bg-slate-500',
      strokeHex: '#94A3B8',
    };
  }
  if (id === 'inventory' || costBucket === 'inventory') {
    return {
      barColorClass: 'bg-slate-600 dark:bg-slate-400',
      strokeHex: '#475569',
    };
  }
  if (id === 'operating') {
    return {
      barColorClass: 'bg-slate-500 dark:bg-teal-400',
      strokeHex: '#64748B',
    };
  }
  if (id === 'household' || costBucket === 'household') {
    return {
      barColorClass: 'bg-amber-500 dark:bg-amber-400',
      strokeHex: '#F59E0B',
    };
  }
  if (id === 'loan_payment' || costBucket === 'loan_payment') {
    return {
      barColorClass: 'bg-red-600 dark:bg-red-500',
      strokeHex: '#DC2626',
    };
  }
  if (
    id === 'savings_withdrawal' ||
    costBucket === 'savings_withdrawal' ||
    id === 'savings_deposit' ||
    costBucket === 'savings_deposit'
  ) {
    return {
      barColorClass: 'bg-teal-500 dark:bg-teal-400',
      strokeHex: '#14B8A6',
    };
  }
  return CUSTOM_SLICE_PALETTE[customIndex % CUSTOM_SLICE_PALETTE.length];
}

export function buildMoneyBreakdownSlices(
  entries: BudgetEntry[],
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
  summary: LedgerSummary,
  maxSlices = 5,
): MoneyBreakdownSlice[] {
  const safeMax = Math.max(2, Math.round(maxSlices));
  const rawItems: Array<{
    id: string;
    label: string;
    amount: number;
    costBucket?: string;
  }> = [];

  if (entries.length > 0) {
    const expenseTotalsByCat = new Map<string, number>();
    for (const entry of entries) {
      const amount = Math.max(0, Number(entry.amount) || 0);
      if (amount <= 0) continue;
      if (getSavingsEntryKind(entry, categories) === 'spend') continue;
      const meta = getCategoryMeta(entry.category, categories);
      if (meta.flow !== 'expense') continue;
      expenseTotalsByCat.set(
        meta.id,
        round2((expenseTotalsByCat.get(meta.id) ?? 0) + amount),
      );
    }

    for (const [catId, amount] of expenseTotalsByCat.entries()) {
      if (amount <= 0) continue;
      const meta = getCategoryMeta(catId, categories);
      rawItems.push({
        id: meta.id,
        label: meta.label,
        amount,
        costBucket: meta.costBucket,
      });
    }
  } else {
    if (summary.inventoryCosts > 0) {
      rawItems.push({
        id: 'inventory',
        label: 'Goods & Supplies',
        amount: summary.inventoryCosts,
        costBucket: 'inventory',
      });
    }
    if (summary.operatingExpenses > 0) {
      rawItems.push({
        id: 'operating',
        label: 'Shop Bills',
        amount: summary.operatingExpenses,
        costBucket: 'operating',
      });
    }
    if (summary.householdDraw > 0) {
      rawItems.push({
        id: 'household',
        label: 'Personal/Family Spending',
        amount: summary.householdDraw,
        costBucket: 'household',
      });
    }
    if (summary.existingLoanPayments > 0) {
      rawItems.push({
        id: 'loan_payment',
        label: 'Loan Payments',
        amount: summary.existingLoanPayments,
        costBucket: 'loan_payment',
      });
    }
    if (summary.savingsDepositsFromLedger > 0) {
      rawItems.push({
        id: 'savings_deposit',
        label: 'Savings Deposit',
        amount: summary.savingsDepositsFromLedger,
        costBucket: 'savings_deposit',
      });
    }
  }

  const positiveSurplus = Math.max(0, round2(summary.netSurplusAfterHouseholdAndLoans));
  if (positiveSurplus > 0) {
    rawItems.push({
      id: 'surplus',
      label: 'Money Left Over',
      amount: positiveSurplus,
    });
  }

  const sorted = rawItems
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  if (sorted.length === 0) return [];

  let finalItems = sorted;
  if (sorted.length > safeMax) {
    const keepCount = safeMax - 1;
    const topItems = sorted.slice(0, keepCount);
    const remainingSum = round2(
      sorted.slice(keepCount).reduce((sum, item) => sum + item.amount, 0),
    );
    finalItems = [
      ...topItems,
      {
        id: 'others',
        label: 'Others',
        amount: remainingSum,
      },
    ];
  }

  const sliceAmountSum = finalItems.reduce((sum, item) => sum + item.amount, 0);
  const totalInflow = summary.totalIncome + summary.savingsWithdrawalsFromLedger;
  const compositionBase = Math.max(totalInflow, sliceAmountSum, 1);

  let customIdx = 0;
  return finalItems.map((item) => {
    const visual = getSliceVisual(item.id, item.costBucket, customIdx);
    if (
      item.id !== 'surplus' &&
      item.id !== 'others' &&
      item.id !== 'inventory' &&
      item.id !== 'operating' &&
      item.id !== 'household' &&
      item.id !== 'loan_payment' &&
      item.id !== 'savings_withdrawal' &&
      item.id !== 'savings_deposit'
    ) {
      customIdx += 1;
    }
    return {
      id: item.id,
      label: item.label,
      amount: round2(item.amount),
      percent: Math.round((item.amount / compositionBase) * 100),
      barColorClass: visual.barColorClass,
      strokeHex: visual.strokeHex,
    };
  });
}

const MONTH_LOOKUP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function buildSafeIsoDate(year: number, month1Based: number, day: number): string | null {
  if (month1Based < 1 || month1Based > 12 || day < 1 || day > 31) return null;
  const candidate = new Date(year, month1Based - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month1Based - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return getTodayIsoDate(candidate);
}

export function extractExplicitDateFromText(
  text: string,
  referenceDateIso = getTodayIsoDate(),
): string | null {
  const input = (text ?? '').trim();
  if (!input) return null;

  const isoMatch = input.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch && isIsoDateString(isoMatch[1])) {
    return isoMatch[1];
  }

  const lower = input.toLowerCase();
  if (/\byesterday\b/.test(lower)) {
    return offsetIsoDateFrom(referenceDateIso, -1);
  }
  if (/\btoday\b/.test(lower)) {
    return isIsoDateString(referenceDateIso) ? referenceDateIso : getTodayIsoDate();
  }

  const refYear = isIsoDateString(referenceDateIso)
    ? Number(referenceDateIso.slice(0, 4))
    : new Date().getFullYear();

  const monthNameMatch = input.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:,?\s*(\d{4}))?\b/i,
  );
  if (monthNameMatch) {
    const monthKey = monthNameMatch[1].toLowerCase().replace('.', '');
    const monthNum = MONTH_LOOKUP[monthKey];
    const dayNum = Number(monthNameMatch[2]);
    const yearNum = monthNameMatch[3] ? Number(monthNameMatch[3]) : refYear;
    if (monthNum) {
      const parsed = buildSafeIsoDate(yearNum, monthNum, dayNum);
      if (parsed) return parsed;
    }
  }

  const slashMatch = input.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  if (slashMatch) {
    const monthNum = Number(slashMatch[1]);
    const dayNum = Number(slashMatch[2]);
    const yearNum = slashMatch[3] ? Number(slashMatch[3]) : refYear;
    const parsed = buildSafeIsoDate(yearNum, monthNum, dayNum);
    if (parsed) return parsed;
  }

  return null;
}

export interface ParsedChatTransaction {
  amount: number;
  dateIso: string;
  description: string;
  keywordText: string;
  matchedCategories: CategoryDefinition[];
  suggestedSavingsDestination?: SavingsWithdrawalDestination;
}

const QUESTION_PREFIX_RE =
  /^(?:can|could|should|would|will|how|what|why|when|where|which|who|is|are|do|does|did|tell|explain|analyze|analyse|advise|help|check|compare|calculate)\b/i;

const CATEGORY_ALIAS_KEYWORDS: Record<string, string[]> = {
  income: ['sale', 'sales', 'sold', 'revenue', 'income', 'earning', 'earnings', 'cashier'],
  inventory: ['supply', 'supplies', 'stock', 'restock', 'inventory', 'goods', 'rice', 'oil', 'meat', 'produce', 'flour', 'ingredients', 'merchandise'],
  operating: ['bill', 'bills', 'rent', 'gas', 'fuel', 'lpg', 'electric', 'electricity', 'power', 'water', 'wifi', 'internet', 'stall', 'utilities', 'utility', 'repair', 'transport', 'delivery'],
  household: ['family', 'personal', 'home', 'household', 'groceries', 'grocery', 'allowance', 'school', 'tuition', 'medicine', 'dinner', 'lunch'],
  loan_payment: ['loan', 'loans', 'debt', 'installment', 'repayment', 'amortization', 'lender', 'mfi', 'coop', 'co-op'],
  savings_deposit: ['deposit', 'deposited', 'save', 'saved', 'saving', 'stash', 'stashed', 'piggy'],
  savings_withdrawal: ['withdraw', 'withdrew', 'withdrawal', 'withdrawn', 'pullout', 'cashout'],
};

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'for',
  'on',
  'in',
  'out',
  'to',
  'from',
  'of',
  'my',
  'i',
  'we',
  'spent',
  'paid',
  'pay',
  'log',
  'add',
  'record',
  'got',
  'made',
  'earned',
  'received',
  'bought',
  'today',
  'yesterday',
]);

function stripDateTokens(text: string): string {
  return text
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(
      /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+\d{1,2}(?:,?\s*\d{4})?\b/gi,
      ' ',
    )
    .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b/g, ' ')
    .replace(/\b(?:today|yesterday)\b/gi, ' ');
}

export function parseChatTransaction(
  input: string,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
  referenceDateIso = getTodayIsoDate(),
): ParsedChatTransaction | null {
  const trimmed = (input ?? '').trim();
  if (!trimmed) return null;

  // Treat clear questions and advice prompts as advisory chat, not transactions
  if (trimmed.includes('?') || QUESTION_PREFIX_RE.test(trimmed)) {
    return null;
  }

  const explicitDate = extractExplicitDateFromText(trimmed, referenceDateIso);
  const dateIso = explicitDate ?? (isIsoDateString(referenceDateIso) ? referenceDateIso : getTodayIsoDate());

  const withoutDates = stripDateTokens(trimmed);
  const amountRegex = /(?:₱|\$|₹|₦|ksh|php|usd|inr|ngn)?\s*(\d[\d,]*(?:\.\d{1,2})?)\b/i;
  const amountMatch = withoutDates.match(amountRegex);
  if (!amountMatch) return null;

  const numericAmount = Number(amountMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return null;

  const remainingText = withoutDates
    .replace(amountMatch[0], ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!remainingText) return null;

  const rawLowerWords = remainingText
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);

  const words = rawLowerWords.filter((w) => !STOP_WORDS.has(w));

  if (words.length === 0) return null;

  // 1. Direct match against category labels scored by specificity
  const scoredDirect = categories
    .map((cat) => {
      const labelTokens = cat.label
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
      const score = words.reduce((acc, word) => {
        const hit = labelTokens.some(
          (token) =>
            token === word ||
            (word.length >= 3 && token.includes(word)) ||
            (token.length >= 3 && word.includes(token)),
        );
        return hit ? acc + 1 : acc;
      }, 0);
      return { cat, score };
    })
    .filter((item) => item.score > 0);

  const maxDirectScore = scoredDirect.reduce((m, item) => Math.max(m, item.score), 0);
  const directMatches =
    maxDirectScore > 0
      ? scoredDirect.filter((item) => item.score === maxDirectScore).map((item) => item.cat)
      : [];

  // 2. Alias keyword match if no direct label match
  let matchedCategories = directMatches;
  if (matchedCategories.length === 0) {
    const aliasMatchedIds = new Set<string>();
    for (const [bucketId, aliases] of Object.entries(CATEGORY_ALIAS_KEYWORDS)) {
      if (words.some((w) => aliases.includes(w))) {
        for (const cat of categories) {
          if (cat.id === bucketId || cat.costBucket === bucketId) {
            aliasMatchedIds.add(cat.id);
          }
        }
      }
    }
    matchedCategories = categories.filter((cat) => aliasMatchedIds.has(cat.id));
  }

  // Build clean human description
  const cleanedDescription = remainingText
    .replace(/^(?:on|for|to|from)\s+/i, '')
    .trim();
  const displayDesc = cleanedDescription
    ? cleanedDescription.charAt(0).toUpperCase() + cleanedDescription.slice(1)
    : matchedCategories[0]?.label ?? 'Store transaction';

  return {
    amount: round2(numericAmount),
    dateIso,
    description: displayDesc,
    keywordText: words.join(' '),
    matchedCategories,
  };
}

export function getAvailableMoneyLeftOverForDeposit(
  entries: BudgetEntry[],
  loans: LoanObligation[],
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
  targetDateIso?: string,
  editingEntryId?: string,
): number {
  const candidateEntries = editingEntryId
    ? entries.filter((item) => item.id !== editingEntryId)
    : entries;

  const scopedEntries =
    targetDateIso && isIsoDateString(targetDateIso)
      ? filterEntriesForPeriod(candidateEntries, 'all_time', targetDateIso)
      : candidateEntries;

  const summary = calculateLedgerSummary(
    scopedEntries,
    loans,
    { enabled: false, principalAmount: 0, paymentPerPeriod: 0, purpose: '' },
    'all_time',
    '',
    categories,
    { useRecordedLoansOnly: true },
  );

  return round2(summary.netSurplusAfterHouseholdAndLoans);
}

export function getAvailableSavingsBalanceForGoal(
  goal: SavingsGoal,
  entries: BudgetEntry[] = [],
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
  editingEntryId?: string,
): number {
  const current = Math.max(0, Number(goal.currentAmount) || 0);
  if (!editingEntryId) {
    return round2(current);
  }
  const editingEntry = entries.find((item) => item.id === editingEntryId);
  if (!editingEntry || editingEntry.savingsGoalId !== goal.id) {
    return round2(current);
  }
  const oldAmount = Math.max(0, Number(editingEntry.amount) || 0);
  const oldKind = getSavingsEntryKind(editingEntry, categories);
  if (oldKind === 'withdrawal' || oldKind === 'spend') {
    return round2(current + oldAmount);
  }
  if (oldKind === 'deposit') {
    return Math.max(0, round2(current - oldAmount));
  }
  return round2(current);
}

export interface TransactionLinkValidation {
  valid: boolean;
  missingTarget?:
    | 'loan'
    | 'savings_goal'
    | 'savings_goal_balance'
    | 'savings_deposit_funds'
    | 'savings_destination';
  error?: string;
}

export function validateTransactionLinks(params: {
  categoryId: string;
  categories?: CategoryDefinition[];
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  selectedLoanId?: string;
  selectedSavingsGoalId?: string;
  amount?: number;
  entries?: BudgetEntry[];
  entryDate?: string;
  editingEntryId?: string;
  savingsDestination?: SavingsWithdrawalDestination | '';
  requireWithdrawalDestination?: boolean;
  currency?: CurrencyCode;
}): TransactionLinkValidation {
  const categories = params.categories ?? DEFAULT_CATEGORIES;
  const currency = params.currency ?? 'PHP';
  const meta = getCategoryMeta(params.categoryId, categories);
  const isLoanPayment =
    meta.id === 'loan_payment' || meta.costBucket === 'loan_payment';

  if (isLoanPayment) {
    const activeLoans = params.loans.filter(
      (loan) => (Number(loan.remainingBalance) || 0) > 0,
    );
    if (activeLoans.length === 0) {
      return {
        valid: false,
        missingTarget: 'loan',
        error:
          'No active loans with a remaining balance. Please add an active loan in My Loans first.',
      };
    }
    if (
      !params.selectedLoanId ||
      !activeLoans.some((loan) => loan.id === params.selectedLoanId)
    ) {
      return {
        valid: false,
        missingTarget: 'loan',
        error: 'Please choose which active loan this payment is for.',
      };
    }
  }

  const savingsKind = isSavingsCategory(params.categoryId, categories);
  if (savingsKind !== null) {
    const activeGoals = getActiveSavingsGoals(params.savingsGoals);
    if (activeGoals.length === 0) {
      return {
        valid: false,
        missingTarget: 'savings_goal',
        error:
          'No active savings goals yet. Please create an active savings goal in Savings first.',
      };
    }
    const matchedGoal = params.selectedSavingsGoalId
      ? activeGoals.find((goal) => goal.id === params.selectedSavingsGoalId)
      : undefined;
    if (!matchedGoal) {
      return {
        valid: false,
        missingTarget: 'savings_goal',
        error: 'Please choose which active savings goal this transfer is for.',
      };
    }

    const numericAmount =
      typeof params.amount === 'number' && Number.isFinite(params.amount)
        ? round2(params.amount)
        : null;

    if (numericAmount !== null && numericAmount > 0) {
      if (savingsKind === 'deposit' && Array.isArray(params.entries)) {
        const availableCash = getAvailableMoneyLeftOverForDeposit(
          params.entries,
          params.loans,
          categories,
          params.entryDate,
          params.editingEntryId,
        );
        if (availableCash <= 0 || numericAmount > availableCash) {
          const displayAvailable = Math.max(0, availableCash);
          return {
            valid: false,
            missingTarget: 'savings_deposit_funds',
            error: `Not enough Money Left Over to deposit ${formatCurrency(numericAmount, currency)}. You currently have ${formatCurrency(displayAvailable, currency)} available in Money Left Over.`,
          };
        }
      }

      if (savingsKind === 'withdrawal' || savingsKind === 'spend') {
        const availableSaved = getAvailableSavingsBalanceForGoal(
          matchedGoal,
          params.entries ?? [],
          categories,
          params.editingEntryId,
        );
        if (availableSaved <= 0) {
          return {
            valid: false,
            missingTarget: 'savings_goal_balance',
            error: `"${matchedGoal.name}" currently has ${formatCurrency(0, currency)} saved. Deposit funds first before withdrawing.`,
          };
        }
        if (numericAmount > availableSaved) {
          return {
            valid: false,
            missingTarget: 'savings_goal_balance',
            error: `"${matchedGoal.name}" only has ${formatCurrency(availableSaved, currency)} saved right now. Please enter ${formatCurrency(availableSaved, currency)} or less.`,
          };
        }
      }
    }
  }

  return { valid: true };
}

export function canDeleteSavingsGoal(
  goal: SavingsGoal,
  currency: CurrencyCode = 'PHP',
): { allowed: boolean; reason?: string } {
  const saved = round2(Math.max(0, Number(goal.currentAmount) || 0));
  if (saved > 0) {
    return {
      allowed: false,
      reason: `"${goal.name}" still has ${formatCurrency(saved, currency)} saved. Please withdraw all remaining funds from this goal first before deleting it.`,
    };
  }
  return { allowed: true };
}

export const DEFAULT_PAGE_SIZE = 5;

export interface PaginatedResult<T> {
  items: T[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize = DEFAULT_PAGE_SIZE,
): PaginatedResult<T> {
  const safePageSize = Math.max(1, Math.floor(Number(pageSize) || DEFAULT_PAGE_SIZE));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const requested = Math.floor(Number(page) || 1);
  const currentPage = Math.min(Math.max(1, requested), totalPages);
  const startIndex = (currentPage - 1) * safePageSize;
  const endIndex = Math.min(startIndex + safePageSize, totalItems);
  return {
    items: items.slice(startIndex, endIndex),
    currentPage,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
  };
}

export interface LoanPaymentHistoryRow {
  entry: BudgetEntry;
  lenderLabel: string;
  isLoanRemoved: boolean;
  isPaidOff: boolean;
}

function inferLoanNameFromDescription(description: string): string | null {
  const match = (description ?? '').trim().match(/^Payment to\s+(.+)$/i);
  return match && match[1].trim() ? match[1].trim() : null;
}

export function getLoanPaymentHistory(
  entries: BudgetEntry[],
  loans: LoanObligation[],
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES,
): LoanPaymentHistoryRow[] {
  const paymentEntries = entries.filter((entry) => {
    const meta = getCategoryMeta(entry.category, categories);
    return entry.category === 'loan_payment' || meta.costBucket === 'loan_payment';
  });

  const sorted = [...paymentEntries].sort((a, b) =>
    (b.dateLabel ?? '').localeCompare(a.dateLabel ?? ''),
  );

  return sorted.map((entry) => {
    const linkedLoan = entry.loanId
      ? loans.find((loan) => loan.id === entry.loanId)
      : undefined;
    if (linkedLoan) {
      return {
        entry,
        lenderLabel: linkedLoan.lenderName,
        isLoanRemoved: false,
        isPaidOff: (Number(linkedLoan.remainingBalance) || 0) <= 0,
      };
    }
    if (entry.loanId) {
      return {
        entry,
        lenderLabel:
          entry.loanName?.trim() ||
          inferLoanNameFromDescription(entry.description) ||
          'Previous Loan',
        isLoanRemoved: true,
        isPaidOff: false,
      };
    }
    return {
      entry,
      lenderLabel: entry.loanName?.trim() || 'Loan Payment',
      isLoanRemoved: false,
      isPaidOff: false,
    };
  });
}

export function isPendingChatTransaction(
  tx?: { status?: string } | null,
): boolean {
  return Boolean(
    tx && (tx.status === 'confirming' || tx.status === 'needs_category'),
  );
}

export function hasPendingChatTransaction(
  items: Array<{ tx?: { status?: string } | null }>,
): boolean {
  return items.some((item) => isPendingChatTransaction(item.tx));
}

export interface EntryDisplayInfo {
  categoryLabel: string;
  linkedLabel?: string;
  isSavingsPurchase: boolean;
  flow: TransactionFlow;
  amountPrefix: '+' | '-' | '';
  amountSuffix: string;
}

export function getEntryDisplayInfo(
  entry: BudgetEntry,
  categories: CategoryDefinition[],
  loans: LoanObligation[],
  savingsGoals: SavingsGoal[],
): EntryDisplayInfo {
  const savingsKind = getSavingsEntryKind(entry, categories);
  const meta = getCategoryMeta(entry.category, categories);
  const linkedLoan = entry.loanId
    ? loans.find((l) => l.id === entry.loanId)
    : undefined;
  const linkedGoal = entry.savingsGoalId
    ? savingsGoals.find((g) => g.id === entry.savingsGoalId)
    : undefined;
  const linkedLabel = linkedLoan?.lenderName ?? entry.loanName ?? linkedGoal?.name;

  if (savingsKind === 'spend') {
    return {
      categoryLabel: 'Savings Purchase',
      linkedLabel,
      isSavingsPurchase: true,
      flow: 'expense',
      amountPrefix: '',
      amountSuffix: ' (from savings)',
    };
  }

  return {
    categoryLabel: meta.label,
    linkedLabel,
    isSavingsPurchase: false,
    flow: meta.flow,
    amountPrefix: meta.flow === 'income' ? '+' : '-',
    amountSuffix: '',
  };
}

export function normalizeMonthlyDays(days?: number[]): number[] {
  if (!Array.isArray(days) || days.length === 0) return [];
  const valid = new Set<number>();
  for (const raw of days) {
    const num = Math.floor(Number(raw));
    if (Number.isFinite(num) && num >= 1 && num <= 31) {
      valid.add(num);
    }
  }
  return Array.from(valid).sort((a, b) => a - b);
}

function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function formatRecurrenceLabel(reminder: CalendarReminder): string {
  if (reminder.recurrence === 'weekly') return 'Weekly';
  if (reminder.recurrence === 'monthly') return 'Monthly';
  if (reminder.recurrence === 'monthly_days') {
    const days = normalizeMonthlyDays(reminder.monthlyDays);
    if (days.length === 0) return 'Monthly';
    return `Monthly on ${days.map(formatOrdinalDay).join(' & ')}`;
  }
  return 'One-time';
}

function buildClampedMonthIso(year: number, month0: number, desiredDay: number): string {
  const daysInMonth = new Date(year, month0 + 1, 0).getDate();
  const clampedDay = Math.min(Math.max(1, desiredDay), daysInMonth);
  return getTodayIsoDate(new Date(year, month0, clampedDay));
}

function getReminderUrgencyLabel(
  status: ReminderOccurrenceStatus,
  daysUntilDue: number,
): string {
  if (status === 'paid') return 'Paid / Done';
  if (daysUntilDue < 0) {
    const overdueDays = Math.abs(daysUntilDue);
    return overdueDays === 1 ? 'Overdue by 1 day' : `Overdue by ${overdueDays} days`;
  }
  if (daysUntilDue === 0) return 'Due today';
  if (daysUntilDue === 1) return 'Due tomorrow';
  return `Due in ${daysUntilDue} days`;
}

export function expandReminderOccurrences(
  reminders: CalendarReminder[],
  rangeStartIso: string,
  rangeEndIso: string,
  referenceDateIso = getTodayIsoDate(),
): ReminderOccurrence[] {
  if (!isIsoDateString(rangeStartIso) || !isIsoDateString(rangeEndIso)) {
    return [];
  }
  const occurrences: ReminderOccurrence[] = [];
  const MAX_OCCURRENCES_PER_REMINDER = 600;

  for (const reminder of reminders) {
    if (!reminder || !isIsoDateString(reminder.startDate)) continue;
    const startIso = reminder.startDate.trim();
    const endDateIso =
      reminder.endCondition === 'on_date' &&
      reminder.endDate &&
      isIsoDateString(reminder.endDate)
        ? reminder.endDate.trim()
        : null;
    const maxCount =
      reminder.endCondition === 'after_count'
        ? Math.max(1, Math.floor(Number(reminder.maxOccurrences) || 1))
        : MAX_OCCURRENCES_PER_REMINDER;

    const completedSet = new Set(reminder.completedDates ?? []);
    const skippedSet = new Set(reminder.skippedDates ?? []);
    const candidateDates: string[] = [];

    if (reminder.recurrence === 'none') {
      if (!endDateIso || startIso <= endDateIso) {
        candidateDates.push(startIso);
      }
    } else if (reminder.recurrence === 'weekly') {
      for (let i = 0; i < MAX_OCCURRENCES_PER_REMINDER; i++) {
        const candidate = offsetIsoDateFrom(startIso, i * 7);
        if (endDateIso && candidate > endDateIso) break;
        if (candidate > rangeEndIso && reminder.endCondition === 'never') break;
        candidateDates.push(candidate);
        if (candidateDates.length >= maxCount) break;
        if (candidate > rangeEndIso) break;
      }
    } else if (reminder.recurrence === 'monthly') {
      for (let i = 0; i < MAX_OCCURRENCES_PER_REMINDER; i++) {
        const candidate = addMonthsToIsoDate(startIso, i);
        if (endDateIso && candidate > endDateIso) break;
        if (candidate > rangeEndIso && reminder.endCondition === 'never') break;
        candidateDates.push(candidate);
        if (candidateDates.length >= maxCount) break;
        if (candidate > rangeEndIso) break;
      }
    } else if (reminder.recurrence === 'monthly_days') {
      const [startYear, startMonth1] = startIso.split('-').map(Number);
      const startDay = Number(startIso.split('-')[2]);
      const days = normalizeMonthlyDays(reminder.monthlyDays);
      const activeDays = days.length > 0 ? days : [startDay];

      let monthOffset = 0;
      while (monthOffset < 240 && candidateDates.length < maxCount) {
        const totalMonths = startMonth1 - 1 + monthOffset;
        const year = startYear + Math.floor(totalMonths / 12);
        const month0 = ((totalMonths % 12) + 12) % 12;

        const seenInMonth = new Set<string>();
        let passedEndLimit = false;
        for (const day of activeDays) {
          const candidate = buildClampedMonthIso(year, month0, day);
          if (candidate < startIso) continue;
          if (seenInMonth.has(candidate)) continue;
          seenInMonth.add(candidate);
          if (endDateIso && candidate > endDateIso) {
            passedEndLimit = true;
            break;
          }
          if (candidate > rangeEndIso && reminder.endCondition === 'never') {
            passedEndLimit = true;
            break;
          }
          candidateDates.push(candidate);
          if (candidateDates.length >= maxCount) break;
        }
        if (passedEndLimit) break;
        if (
          buildClampedMonthIso(year, month0, 1) > rangeEndIso &&
          reminder.endCondition === 'never'
        ) {
          break;
        }
        monthOffset += 1;
      }
    }

    for (const dateIso of candidateDates) {
      if (skippedSet.has(dateIso)) continue;
      if (dateIso < rangeStartIso || dateIso > rangeEndIso) continue;

      const isPaid = completedSet.has(dateIso);
      const daysUntilDue = getDaysUntilDue(dateIso, referenceDateIso) ?? 0;
      const status: ReminderOccurrenceStatus = isPaid
        ? 'paid'
        : daysUntilDue < 0
          ? 'overdue'
          : 'upcoming';
      const leadDays = Math.max(0, Number(reminder.leadDays) || 0);
      const inAlertWindow = !isPaid && daysUntilDue <= leadDays;

      occurrences.push({
        reminder,
        occurrenceDate: dateIso,
        status,
        daysUntilDue,
        urgencyLabel: getReminderUrgencyLabel(status, daysUntilDue),
        inAlertWindow,
      });
    }
  }

  return occurrences.sort((a, b) => {
    const cmp = a.occurrenceDate.localeCompare(b.occurrenceDate);
    if (cmp !== 0) return cmp;
    return a.reminder.title.localeCompare(b.reminder.title);
  });
}

export function getDueRemindersAlertList(
  reminders: CalendarReminder[],
  referenceDateIso = getTodayIsoDate(),
): ReminderOccurrence[] {
  const safeRef = isIsoDateString(referenceDateIso)
    ? referenceDateIso.trim()
    : getTodayIsoDate();
  const rangeStart = offsetIsoDateFrom(safeRef, -30);
  const rangeEnd = offsetIsoDateFrom(safeRef, 7);

  return expandReminderOccurrences(reminders, rangeStart, rangeEnd, safeRef)
    .filter((occ) => occ.inAlertWindow)
    .sort((a, b) => {
      if (a.daysUntilDue !== b.daysUntilDue) {
        return a.daysUntilDue - b.daysUntilDue;
      }
      return a.reminder.title.localeCompare(b.reminder.title);
    });
}

export type ConciseReminderBadgeTone = 'paid' | 'overdue' | 'due_today' | 'upcoming';

export interface ConciseReminderBadge {
  label: 'Paid' | 'Overdue' | 'Due today' | 'Upcoming';
  tone: ConciseReminderBadgeTone;
}

export function getConciseReminderBadge(
  occurrence: Pick<ReminderOccurrence, 'status' | 'daysUntilDue'>,
): ConciseReminderBadge {
  if (occurrence.status === 'paid') {
    return { label: 'Paid', tone: 'paid' };
  }
  if (occurrence.status === 'overdue') {
    return { label: 'Overdue', tone: 'overdue' };
  }
  if (occurrence.daysUntilDue === 0) {
    return { label: 'Due today', tone: 'due_today' };
  }
  return { label: 'Upcoming', tone: 'upcoming' };
}

export function sortDayReminderOccurrences(
  occurrences: ReminderOccurrence[],
): ReminderOccurrence[] {
  const rank = (occ: ReminderOccurrence): number => {
    if (occ.status === 'overdue') return 0;
    if (occ.status === 'upcoming' && occ.daysUntilDue === 0) return 1;
    if (occ.status === 'upcoming') return 2;
    return 3;
  };
  return [...occurrences].sort((a, b) => {
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return a.reminder.title.localeCompare(b.reminder.title);
  });
}

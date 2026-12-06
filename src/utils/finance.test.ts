import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CATEGORIES,
  MAX_SAVINGS_GOALS,
  addMonthsToIsoDate,
  buildGoalBalancePreview,
  buildLoanSchedule,
  buildMoneyBreakdownSlices,
  buildSummarySparklines,
  calculateLedgerSummary,
  canCloseSavingsGoal,
  canDeleteCategory,
  canDeleteSavingsGoal,
  expandReminderOccurrences,
  extractExplicitDateFromText,
  filterEntriesForPeriod,
  formatCalendarDate,
  formatCurrency,
  formatFriendlyAdvisorError,
  formatRecurrenceLabel,
  getActiveSavingsGoals,
  getClosedSavingsGoals,
  getConciseReminderBadge,
  getDayBreakdown,
  getDaysUntilDue,
  getDueLoansAlertList,
  getDueRemindersAlertList,
  getEntryDisplayInfo,
  getFriendlyPeriodStatusText,
  getLoanPaymentHistory,
  getMonthCalendarGrid,
  getPeriodDateRange,
  getSavingsSummary,
  hasPendingChatTransaction,
  hasProposedLoanInput,
  isGeneralCapabilityQuestion,
  mergeSystemCategories,
  normalizeLoanPaymentToCadence,
  paginateItems,
  parseChatTransaction,
  sortDayReminderOccurrences,
  syncLoansWithEntries,
  syncSavingsGoalsWithEntries,
  validateAdvisorRequest,
  validateNewCategoryLabel,
  validateTransactionLinks,
} from './finance.ts';
import type {
  BudgetEntry,
  CalendarReminder,
  CategoryDefinition,
  LoanObligation,
  ProposedLoan,
  SavingsGoal,
} from '../types/advisor.ts';

const emptyProposed: ProposedLoan = {
  enabled: false,
  principalAmount: 0,
  paymentPerPeriod: 0,
  purpose: '',
};

test('calculateLedgerSummary computes weekly cash flow and avoids double counting loan payments', () => {
  const entries: BudgetEntry[] = [
    { id: '1', dateLabel: '2026-11-24', category: 'income', description: 'Food stall sales', amount: 12000 },
    { id: '2', dateLabel: '2026-11-24', category: 'inventory', description: 'Produce & meat', amount: 5400 },
    { id: '3', dateLabel: '2026-11-25', category: 'operating', description: 'LPG & stall rent', amount: 1800 },
    { id: '4', dateLabel: '2026-11-26', category: 'household', description: 'Family groceries', amount: 2200 },
    { id: '5', dateLabel: '2026-11-27', category: 'loan_payment', description: 'MFI weekly installment', amount: 1200 },
  ];

  const loans: LoanObligation[] = [
    {
      id: 'l1',
      lenderName: 'Community MFI',
      remainingBalance: 8400,
      paymentPerPeriod: 1200,
      cadence: 'weekly',
      interestNote: '2% monthly flat',
      nextDueDate: '2026-11-29',
    },
  ];

  const summary = calculateLedgerSummary(entries, loans, emptyProposed, 'weekly');

  assert.equal(summary.totalIncome, 12000);
  assert.equal(summary.inventoryCosts, 5400);
  assert.equal(summary.operatingExpenses, 1800);
  assert.equal(summary.householdDraw, 2200);
  assert.equal(summary.existingLoanPayments, 1200);
  assert.equal(summary.netBusinessOperatingCashFlow, 4800);
  assert.equal(summary.netSurplusAfterHouseholdAndLoans, 1400);
  assert.equal(summary.debtToIncomePercent, 10);
  assert.equal(summary.debtServiceToOperatingCashFlowPercent, 25);
  assert.equal(summary.recommendedEmergencyBufferTarget, (5400 + 1800 + 1200) * 4);
  assert.equal(summary.safeBorrowingStatus, 'healthy');
  assert.equal(summary.dataCompleteness, 'complete');
});

test('calculateLedgerSummary flags strained debt when proposed loan creates negative surplus or high DTI', () => {
  const entries: BudgetEntry[] = [
    { id: '1', dateLabel: '2026-11-24', category: 'income', description: 'Sales', amount: 1000 },
    { id: '2', dateLabel: '2026-11-24', category: 'inventory', description: 'Stock', amount: 500 },
    { id: '3', dateLabel: '2026-11-24', category: 'operating', description: 'Booth fee', amount: 200 },
    { id: '4', dateLabel: '2026-11-24', category: 'household', description: 'Home needs', amount: 200 },
  ];

  const loans: LoanObligation[] = [
    {
      id: 'l1',
      lenderName: 'Supplier Credit',
      remainingBalance: 400,
      paymentPerPeriod: 80,
      cadence: 'weekly',
      interestNote: '0% if on time',
    },
  ];

  const proposed: ProposedLoan = {
    enabled: true,
    principalAmount: 500,
    paymentPerPeriod: 200,
    purpose: 'Bulk stock',
  };

  const summary = calculateLedgerSummary(entries, loans, proposed, 'weekly');

  assert.equal(summary.netSurplusAfterHouseholdAndLoans, 20);
  assert.equal(summary.projectedLoanPaymentsWithNew, 280);
  assert.equal(summary.projectedDebtToIncomePercent, 28);
  assert.equal(summary.projectedSurplusWithNewLoan, -180);
  assert.equal(summary.safeBorrowingStatus, 'strained');
});

test('normalizeLoanPaymentToCadence converts daily to weekly and weekly to daily', () => {
  const dailyLoan: LoanObligation = {
    id: 'd1',
    lenderName: 'Daily Collector',
    remainingBalance: 500,
    paymentPerPeriod: 10,
    cadence: 'daily',
    interestNote: 'Daily collection',
  };
  assert.equal(normalizeLoanPaymentToCadence(dailyLoan, 'weekly'), 70);
  assert.equal(normalizeLoanPaymentToCadence(dailyLoan, 'daily'), 10);

  const weeklyLoan: LoanObligation = {
    id: 'w1',
    lenderName: 'Co-op',
    remainingBalance: 700,
    paymentPerPeriod: 70,
    cadence: 'weekly',
    interestNote: 'Weekly',
  };
  assert.equal(normalizeLoanPaymentToCadence(weeklyLoan, 'daily'), 10);

  const monthlyLoan: LoanObligation = {
    id: 'm1',
    lenderName: 'Bank MFI',
    remainingBalance: 18000,
    paymentPerPeriod: 3000,
    cadence: 'monthly',
    termMonths: 6,
    interestNote: '6 mos',
  };
  assert.equal(normalizeLoanPaymentToCadence(monthlyLoan, 'daily'), 100);
  assert.equal(normalizeLoanPaymentToCadence(monthlyLoan, 'weekly'), 700);
});

test('calculateLedgerSummary detects partial data when costs are missing', () => {
  const entries: BudgetEntry[] = [
    { id: '1', dateLabel: '2026-11-27', category: 'income', description: 'Tailoring jobs', amount: 300 },
  ];
  const summary = calculateLedgerSummary(entries, [], emptyProposed, 'daily');
  assert.equal(summary.dataCompleteness, 'partial');
  assert.ok(summary.missingDataNotes.length >= 2);
});

test('validateAdvisorRequest rejects completely empty payloads and accepts text-only queries', () => {
  const emptyCheck = validateAdvisorRequest({
    entries: [],
    loans: [],
    rawNotes: '   ',
    userQuestion: '',
  });
  assert.equal(emptyCheck.valid, false);

  const questionCheck = validateAdvisorRequest({
    entries: [],
    loans: [],
    rawNotes: '',
    userQuestion: 'Can you help me organize a weekly food cart budget?',
  });
  assert.equal(questionCheck.valid, true);
});

test('formatCurrency formats positive and negative amounts clearly', () => {
  assert.equal(formatCurrency(1250.5, 'PHP'), '₱1,250.50');
  assert.equal(formatCurrency(-45, 'USD'), '-$45.00');
});

test('formatCalendarDate and due loan helpers handle real YYYY-MM-DD dates', () => {
  assert.equal(formatCalendarDate('2026-11-24'), 'Nov 24, 2026');
  assert.equal(getDaysUntilDue('2026-11-27', '2026-11-27'), 0);
  assert.equal(getDaysUntilDue('2026-11-29', '2026-11-27'), 2);
  assert.equal(getDaysUntilDue('2026-11-25', '2026-11-27'), -2);

  const loans: LoanObligation[] = [
    {
      id: 'soon',
      lenderName: 'Community Lending Group',
      remainingBalance: 10000,
      paymentPerPeriod: 1250,
      cadence: 'weekly',
      interestNote: '8 weeks left',
      nextDueDate: '2026-11-29',
    },
    {
      id: 'overdue',
      lenderName: 'Supplier Credit',
      remainingBalance: 1000,
      paymentPerPeriod: 200,
      cadence: 'weekly',
      interestNote: 'Weekly',
      nextDueDate: '2026-11-26',
    },
    {
      id: 'later',
      lenderName: 'Equipment Co-op',
      remainingBalance: 5000,
      paymentPerPeriod: 500,
      cadence: 'weekly',
      interestNote: 'Monthly',
      nextDueDate: '2026-12-05',
    },
  ];

  const alerts = getDueLoansAlertList(loans, '2026-11-27');
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].loan.id, 'overdue');
  assert.equal(alerts[0].urgencyLabel, 'Overdue by 1 day');
  assert.equal(alerts[1].loan.id, 'soon');
  assert.equal(alerts[1].urgencyLabel, 'Due in 2 days');
});

test('formatFriendlyAdvisorError maps rate limits and raw JSON errors to short human text', () => {
  const rateMsg = formatFriendlyAdvisorError('{"error":{"code":429,"message":"RESOURCE_EXHAUSTED"}}', 429);
  assert.ok(rateMsg.includes('daily limit or rate limit'));
  assert.ok(!rateMsg.includes('{'));
});

test('custom categories aggregate into income and expenses and block deletion when used', () => {
  const customCats: CategoryDefinition[] = [
    ...DEFAULT_CATEGORIES,
    { id: 'cat-catering', label: 'Catering Orders', flow: 'income', isBuiltIn: false },
    { id: 'cat-packaging', label: 'Takeout Boxes', flow: 'expense', isBuiltIn: false },
    { id: 'cat-unused', label: 'Unused Promo', flow: 'expense', isBuiltIn: false },
  ];

  const entries: BudgetEntry[] = [
    { id: '1', dateLabel: '2026-11-27', category: 'cat-catering', description: 'Office lunch tray', amount: 3000 },
    { id: '2', dateLabel: '2026-11-27', category: 'cat-packaging', description: 'Clamshell boxes', amount: 500 },
  ];

  const summary = calculateLedgerSummary(entries, [], emptyProposed, 'weekly', '', customCats);
  assert.equal(summary.totalIncome, 3000);
  assert.equal(summary.operatingExpenses, 500);
  assert.equal(summary.netSurplusAfterHouseholdAndLoans, 2500);

  const usedCheck = canDeleteCategory('cat-catering', entries, customCats);
  assert.equal(usedCheck.allowed, false);
  assert.equal(usedCheck.usageCount, 1);
  assert.ok(usedCheck.reason?.includes('Catering Orders'));

  const unusedCheck = canDeleteCategory('cat-unused', entries, customCats);
  assert.equal(unusedCheck.allowed, true);
  assert.equal(unusedCheck.usageCount, 0);

  const day = getDayBreakdown('2026-11-27', entries, customCats, {
    '2026-11-27': 'Strong catering order today',
  });
  assert.equal(day.incomeTotal, 3000);
  assert.equal(day.expenseTotal, 500);
  assert.equal(day.netTotal, 2500);
  assert.equal(day.categoryTotals.length, 2);
  assert.equal(day.note, 'Strong catering order today');
});

test('getMonthCalendarGrid builds full 7-column weeks for November 2026', () => {
  const grid = getMonthCalendarGrid(2026, 10); // Nov 2026 starts on Sunday (Nov 1) and has 30 days -> 35 cells
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[0].isoDate, '2026-11-01');
  assert.equal(grid[0].inCurrentMonth, true);
  assert.equal(grid[29].isoDate, '2026-11-30');
  assert.equal(grid[30].isoDate, '2026-12-01');
  assert.equal(grid[30].inCurrentMonth, false);
});

test('getPeriodDateRange and filterEntriesForPeriod isolate All-Time up to selected date, Daily date, and 7-day Weekly window', () => {
  const entries: BudgetEntry[] = [
    { id: 'e1', dateLabel: '2026-11-20', category: 'income', description: 'Too old for week ending 27', amount: 1000 },
    { id: 'e2', dateLabel: '2026-11-21', category: 'income', description: 'Start of 7-day window', amount: 2000 },
    { id: 'e3', dateLabel: '2026-11-25', category: 'operating', description: 'Mid-week expense', amount: 500 },
    { id: 'e4', dateLabel: '2026-11-27', category: 'income', description: 'Today sales', amount: 3500 },
    { id: 'e5', dateLabel: '2026-11-28', category: 'income', description: 'Future date excluded', amount: 900 },
  ];

  const allTimeRange25 = getPeriodDateRange('all_time', '2026-11-25');
  assert.equal(allTimeRange25.startIso, '');
  assert.equal(allTimeRange25.endIso, '2026-11-25');
  assert.equal(allTimeRange25.label, 'Up to Nov 25, 2026');

  const allTime20 = filterEntriesForPeriod(entries, 'all_time', '2026-11-20');
  assert.deepEqual(allTime20.map((e) => e.id), ['e1']);

  const allTime25 = filterEntriesForPeriod(entries, 'all_time', '2026-11-25');
  assert.deepEqual(allTime25.map((e) => e.id), ['e1', 'e2', 'e3']);

  const allTime27 = filterEntriesForPeriod(entries, 'all_time', '2026-11-27');
  assert.deepEqual(allTime27.map((e) => e.id), ['e1', 'e2', 'e3', 'e4']);

  const dailyRange = getPeriodDateRange('daily', '2026-11-27');
  assert.equal(dailyRange.startIso, '2026-11-27');
  assert.equal(dailyRange.endIso, '2026-11-27');
  assert.equal(dailyRange.label, 'Nov 27, 2026');

  const dailyEntries = filterEntriesForPeriod(entries, 'daily', '2026-11-27');
  assert.deepEqual(dailyEntries.map((e) => e.id), ['e4']);

  const weeklyRange = getPeriodDateRange('weekly', '2026-11-27');
  assert.equal(weeklyRange.startIso, '2026-11-21');
  assert.equal(weeklyRange.endIso, '2026-11-27');
  assert.equal(weeklyRange.label, 'Nov 21 – Nov 27, 2026');

  const weeklyEntries = filterEntriesForPeriod(entries, 'weekly', '2026-11-27');
  assert.deepEqual(weeklyEntries.map((e) => e.id), ['e2', 'e3', 'e4']);
});

test('syncLoansWithEntries deducts payments, clamps at 0, restores on deletion, and hides paid-off alerts', () => {
  const loans: LoanObligation[] = [
    {
      id: 'loan-a',
      lenderName: 'Community Group',
      initialBalance: 1000,
      remainingBalance: 1000,
      paymentPerPeriod: 400,
      cadence: 'weekly',
      interestNote: 'Weekly',
      nextDueDate: '2026-11-27',
    },
  ];

  const p1: BudgetEntry = {
    id: 'pay-1',
    dateLabel: '2026-11-25',
    category: 'loan_payment',
    description: 'First payment',
    amount: 400,
    loanId: 'loan-a',
  };
  const p2: BudgetEntry = {
    id: 'pay-2',
    dateLabel: '2026-11-27',
    category: 'loan_payment',
    description: 'Overpay final balance',
    amount: 750,
    loanId: 'loan-a',
  };

  // After first payment (400): 1000 - 400 = 600, and nextDueDate advances to next week (2026-12-04)
  const afterOne = syncLoansWithEntries(loans, [p1], '2026-11-27');
  assert.equal(afterOne[0].remainingBalance, 600);
  assert.equal(afterOne[0].nextDueDate, '2026-12-04');
  assert.equal(getDueLoansAlertList(afterOne, '2026-11-27').length, 0);
  assert.equal(getDueLoansAlertList(afterOne, '2026-12-02').length, 1);

  // After overpayment: clamped at 0 -> Paid Off, alert cleared
  const afterTwo = syncLoansWithEntries(afterOne, [p1, p2], '2026-11-27');
  assert.equal(afterTwo[0].remainingBalance, 0);
  assert.equal(getDueLoansAlertList(afterTwo, '2026-11-27').length, 0);

  // Deleting p2 restores exact remaining balance (600) and keeps nextDueDate 2026-12-04
  const afterDeleteTwo = syncLoansWithEntries(afterTwo, [p1], '2026-11-27');
  assert.equal(afterDeleteTwo[0].remainingBalance, 600);
  assert.equal(afterDeleteTwo[0].nextDueDate, '2026-12-04');

  // Deleting p1 restores full initialBalance (1000) and original nextDueDate (2026-11-27)
  const afterDeleteAll = syncLoansWithEntries(afterDeleteTwo, [], '2026-11-27');
  assert.equal(afterDeleteAll[0].remainingBalance, 1000);
  assert.equal(afterDeleteAll[0].nextDueDate, '2026-11-27');
});

test('getFriendlyPeriodStatusText shows clear everyday wording instead of missing-numbers jargon', () => {
  const salesOnlySummary = calculateLedgerSummary(
    [{ id: '1', dateLabel: '2026-11-27', category: 'income', description: 'Sales', amount: 8400 }],
    [],
    emptyProposed,
    'daily',
  );
  assert.equal(
    getFriendlyPeriodStatusText(salesOnlySummary, 'daily', 1),
    'No expenses logged for this date',
  );

  const emptySummary = calculateLedgerSummary([], [], emptyProposed, 'daily');
  assert.equal(
    getFriendlyPeriodStatusText(emptySummary, 'daily', 0),
    'No entries logged for this date',
  );

  const fullSummary = calculateLedgerSummary(
    [
      { id: '1', dateLabel: '2026-11-27', category: 'income', description: 'Sales', amount: 8400 },
      { id: '2', dateLabel: '2026-11-27', category: 'inventory', description: 'Stock', amount: 2000 },
    ],
    [],
    emptyProposed,
    'daily',
  );
  assert.equal(
    getFriendlyPeriodStatusText(fullSummary, 'daily', 2),
    'Sales & expenses logged',
  );
});

test('monthly loan schedule handles advance payments, month-end clamping, and overdue shortfalls', () => {
  assert.equal(addMonthsToIsoDate('2026-01-31', 1), '2026-02-28');

  const monthlyLoan: LoanObligation = {
    id: 'loan-m',
    lenderName: 'City Microbank',
    initialBalance: 42000,
    remainingBalance: 42000,
    paymentPerPeriod: 7000,
    cadence: 'monthly',
    termMonths: 6,
    startDueDate: '2026-11-27',
    nextDueDate: '2026-11-27',
    interestNote: '6 months',
  };

  // Paying 14,000 marks 2 installments Paid (1 month in advance) and moves Next Due Date to Jan 27, 2027
  const advancePayEntry: BudgetEntry = {
    id: 'pay-adv',
    dateLabel: '2026-11-27',
    category: 'loan_payment',
    description: 'Two months paid',
    amount: 14000,
    loanId: 'loan-m',
  };
  const syncedAdvance = syncLoansWithEntries([monthlyLoan], [advancePayEntry], '2026-11-27')[0];
  assert.equal(syncedAdvance.remainingBalance, 28000);
  assert.equal(syncedAdvance.nextDueDate, '2027-01-27');

  const advanceSchedule = buildLoanSchedule(syncedAdvance, [advancePayEntry], '2026-11-27');
  assert.equal(advanceSchedule.installments.length, 6);
  assert.equal(advanceSchedule.totalPaid, 14000);
  assert.equal(advanceSchedule.totalScheduled, 42000);
  assert.equal(advanceSchedule.installments[0].status, 'paid');
  assert.equal(advanceSchedule.installments[1].status, 'paid');
  assert.equal(advanceSchedule.installments[2].dueDate, '2027-01-27');
  assert.equal(advanceSchedule.installments[2].status, 'upcoming');

  // Partial payment (4,000) on a past-due installment (Nov 20, 2026 vs today Nov 27, 2026) -> Overdue & 3,000 short
  const overdueLoan: LoanObligation = {
    ...monthlyLoan,
    id: 'loan-ov',
    startDueDate: '2026-11-20',
    nextDueDate: '2026-11-20',
  };
  const partialEntry: BudgetEntry = {
    id: 'pay-part',
    dateLabel: '2026-11-22',
    category: 'loan_payment',
    description: 'Partial payment',
    amount: 4000,
    loanId: 'loan-ov',
  };
  const syncedPartial = syncLoansWithEntries([overdueLoan], [partialEntry], '2026-11-27')[0];
  assert.equal(syncedPartial.nextDueDate, '2026-11-20');
  const overdueSchedule = buildLoanSchedule(syncedPartial, [partialEntry], '2026-11-27');
  assert.equal(overdueSchedule.installments[0].status, 'overdue');
  assert.equal(overdueSchedule.installments[0].amountPaid, 4000);
  assert.equal(overdueSchedule.installments[0].shortfall, 3000);
});

test('hasProposedLoanInput and calculateLedgerSummary automatically factor in typed test loan details', () => {
  const typedLoan: ProposedLoan = {
    enabled: false,
    principalAmount: 5000,
    paymentPerPeriod: 250,
    purpose: 'Freezer upgrade',
  };
  assert.equal(hasProposedLoanInput(typedLoan), true);
  assert.equal(hasProposedLoanInput(emptyProposed), false);

  const entries: BudgetEntry[] = [
    { id: '1', dateLabel: '2026-11-27', category: 'income', description: 'Sales', amount: 2000 },
    { id: '2', dateLabel: '2026-11-27', category: 'inventory', description: 'Stock', amount: 800 },
  ];

  const summary = calculateLedgerSummary(entries, [], typedLoan, 'weekly');
  assert.equal(summary.projectedLoanPaymentsWithNew, 250);
  assert.equal(summary.projectedSurplusWithNewLoan, 950);
  assert.equal(validateAdvisorRequest({ entries: [], loans: [], proposedLoan: typedLoan }).valid, true);
});

test('Dashboard strict recorded-only mode prevents scheduled loans from leaking into Daily or empty periods', () => {
  const entries: BudgetEntry[] = [
    { id: 's1', dateLabel: '2026-11-26', category: 'loan_payment', description: 'Weekly loan', amount: 1250, loanId: 'l1' },
    { id: 's2', dateLabel: '2026-11-27', category: 'income', description: 'Friday sales', amount: 8400 },
  ];
  const loans: LoanObligation[] = [
    {
      id: 'l1',
      lenderName: 'Community Lending',
      remainingBalance: 10000,
      paymentPerPeriod: 1250,
      cadence: 'weekly',
      interestNote: 'Weekly',
    },
  ];

  // Daily on Nov 27: strictly Nov 27 sales, 0 loan payment leaked
  const nov27Entries = filterEntriesForPeriod(entries, 'daily', '2026-11-27');
  const nov27Summary = calculateLedgerSummary(
    nov27Entries,
    loans,
    emptyProposed,
    'daily',
    '',
    DEFAULT_CATEGORIES,
    { useRecordedLoansOnly: true },
  );
  assert.equal(nov27Summary.totalIncome, 8400);
  assert.equal(nov27Summary.existingLoanPayments, 0);
  assert.equal(nov27Summary.netSurplusAfterHouseholdAndLoans, 8400);

  // Daily on Nov 23 (empty day): all zeros
  const nov23Entries = filterEntriesForPeriod(entries, 'daily', '2026-11-23');
  const nov23Summary = calculateLedgerSummary(
    nov23Entries,
    loans,
    emptyProposed,
    'daily',
    '',
    DEFAULT_CATEGORIES,
    { useRecordedLoansOnly: true },
  );
  assert.equal(nov23Summary.totalIncome, 0);
  assert.equal(nov23Summary.existingLoanPayments, 0);
  assert.equal(nov23Summary.netSurplusAfterHouseholdAndLoans, 0);

  // Weekly ending Nov 27: includes Nov 26 loan payment + Nov 27 sales
  const weekEntries = filterEntriesForPeriod(entries, 'weekly', '2026-11-27');
  const weekSummary = calculateLedgerSummary(
    weekEntries,
    loans,
    emptyProposed,
    'weekly',
    '',
    DEFAULT_CATEGORIES,
    { useRecordedLoansOnly: true },
  );
  assert.equal(weekSummary.totalIncome, 8400);
  assert.equal(weekSummary.existingLoanPayments, 1250);
  assert.equal(weekSummary.netSurplusAfterHouseholdAndLoans, 7150);
});

test('buildMoneyBreakdownSlices caps at Top 5 items and groups remaining smaller items into Others', () => {
  const customCats: CategoryDefinition[] = [
    ...DEFAULT_CATEGORIES,
    { id: 'c-deliv', label: 'Delivery', flow: 'expense', isBuiltIn: false, costBucket: 'operating' },
    { id: 'c-pack', label: 'Packaging', flow: 'expense', isBuiltIn: false, costBucket: 'operating' },
    { id: 'c-promo', label: 'Flyers & Promo', flow: 'expense', isBuiltIn: false, costBucket: 'operating' },
  ];

  const entries: BudgetEntry[] = [
    { id: '1', dateLabel: '2026-11-28', category: 'income', description: 'Sales', amount: 10000 },
    { id: '2', dateLabel: '2026-11-28', category: 'inventory', description: 'Supplies', amount: 3000 },
    { id: '3', dateLabel: '2026-11-28', category: 'operating', description: 'Shop rent', amount: 1500 },
    { id: '4', dateLabel: '2026-11-28', category: 'household', description: 'Family', amount: 1000 },
    { id: '5', dateLabel: '2026-11-28', category: 'loan_payment', description: 'Loan', amount: 500 },
    { id: '6', dateLabel: '2026-11-28', category: 'c-deliv', description: 'Rider', amount: 300 },
    { id: '7', dateLabel: '2026-11-28', category: 'c-pack', description: 'Boxes', amount: 200 },
    { id: '8', dateLabel: '2026-11-28', category: 'c-promo', description: 'Flyers', amount: 100 },
  ];

  const summary = calculateLedgerSummary(entries, [], emptyProposed, 'daily', '', customCats, {
    useRecordedLoansOnly: true,
  });
  const slices = buildMoneyBreakdownSlices(entries, customCats, summary, 5);

  assert.equal(slices.length, 5);
  assert.equal(slices[0].label, 'Money Left Over');
  assert.equal(slices[0].amount, 3400);
  assert.equal(slices[1].label, 'Goods & Supplies');
  assert.equal(slices[1].amount, 3000);
  assert.equal(slices[2].label, 'Shop Bills');
  assert.equal(slices[2].amount, 1500);
  assert.equal(slices[3].label, 'Personal/Family Spending');
  assert.equal(slices[3].amount, 1000);
  assert.equal(slices[4].label, 'Others');
  assert.equal(slices[4].amount, 500 + 300 + 200 + 100);
});

test('validateNewCategoryLabel enforces unique category names across both Money In and Money Out', () => {
  const cats: CategoryDefinition[] = [
    ...DEFAULT_CATEGORIES,
    { id: 'c1', label: 'Online Sales', flow: 'income', isBuiltIn: false },
  ];

  const dupSameFlow = validateNewCategoryLabel('online sales', cats);
  assert.equal(dupSameFlow.valid, false);
  assert.ok(dupSameFlow.error?.includes('already exists'));

  const dupCrossFlow = validateNewCategoryLabel('  Store Sales  ', cats);
  assert.equal(dupCrossFlow.valid, false);
  assert.ok(dupCrossFlow.error?.includes('Money In and Money Out'));

  const unique = validateNewCategoryLabel('Delivery Fees', cats);
  assert.equal(unique.valid, true);
  assert.equal(unique.trimmed, 'Delivery Fees');
});

test('parseChatTransaction handles single-match, multi-match disambiguation, aliases, dates, and questions', () => {
  const catsWithTwoSales: CategoryDefinition[] = [
    ...DEFAULT_CATEGORIES,
    { id: 'c-online', label: 'Online Sales', flow: 'income', isBuiltIn: false },
  ];

  const singleSale = parseChatTransaction('1000 sales', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(singleSale);
  assert.equal(singleSale.amount, 1000);
  assert.equal(singleSale.dateIso, '2026-11-28');
  assert.equal(singleSale.matchedCategories.length, 1);
  assert.equal(singleSale.matchedCategories[0].id, 'income');

  const gasTx = parseChatTransaction('250 gas', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(gasTx);
  assert.equal(gasTx.amount, 250);
  assert.equal(gasTx.matchedCategories.length, 1);
  assert.equal(gasTx.matchedCategories[0].id, 'operating');

  const yesterdaySupplies = parseChatTransaction('yesterday 500 supplies', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(yesterdaySupplies);
  assert.equal(yesterdaySupplies.amount, 500);
  assert.equal(yesterdaySupplies.dateIso, '2026-11-27');
  assert.equal(yesterdaySupplies.matchedCategories[0].id, 'inventory');

  const multiSale = parseChatTransaction('1000 sales', catsWithTwoSales, '2026-11-28');
  assert.ok(multiSale);
  assert.equal(multiSale.matchedCategories.length, 2);
  assert.deepEqual(
    multiSale.matchedCategories.map((c) => c.label),
    ['Store Sales', 'Online Sales'],
  );

  assert.equal(
    parseChatTransaction('Can I afford a 5000 loan right now?', DEFAULT_CATEGORIES, '2026-11-28'),
    null,
  );
  assert.equal(
    parseChatTransaction('Should I save 200 daily', DEFAULT_CATEGORIES, '2026-11-28'),
    null,
  );
});

test('extractExplicitDateFromText detects explicit dates only when present and buildSummarySparklines builds 7-day arrays', () => {
  assert.equal(extractExplicitDateFromText('Can I afford a new loan right now?', '2026-11-28'), null);
  assert.equal(extractExplicitDateFromText('What happened on Nov 25?', '2026-11-28'), '2026-11-25');
  assert.equal(extractExplicitDateFromText('How were sales yesterday?', '2026-11-28'), '2026-11-27');
  assert.equal(extractExplicitDateFromText('Check 2026-11-22 numbers', '2026-11-28'), '2026-11-22');

  const spark = buildSummarySparklines(
    [
      { id: '1', dateLabel: '2026-11-27', category: 'income', description: 'Sales', amount: 1200 },
      { id: '2', dateLabel: '2026-11-28', category: 'income', description: 'Sales', amount: 1500 },
      { id: '3', dateLabel: '2026-11-28', category: 'inventory', description: 'Stock', amount: 400 },
    ],
    '2026-11-28',
    DEFAULT_CATEGORIES,
    7,
  );
  assert.equal(spark.dates.length, 7);
  assert.equal(spark.sales[5], 1200);
  assert.equal(spark.sales[6], 1500);
  assert.equal(spark.expenses[6], 400);
  assert.equal(spark.surplus[6], 1100);
});

test('mergeSystemCategories migrates legacy savings flows to business-funded flows and appends missing categories', () => {
  const legacyCategories: CategoryDefinition[] = [
    { id: 'income', label: 'Store Sales', flow: 'income', isBuiltIn: true },
    { id: 'savings_deposit', label: 'Savings Deposit', flow: 'income', isBuiltIn: true, costBucket: 'savings_deposit' },
    { id: 'savings_withdrawal', label: 'Savings Withdrawal', flow: 'expense', isBuiltIn: true, costBucket: 'savings_withdrawal' },
    { id: 'savings_spend', label: 'Savings Purchase', flow: 'expense', isBuiltIn: true, costBucket: 'savings_spend' },
    { id: 'cat-custom', label: 'Delivery Riders', flow: 'expense', isBuiltIn: false },
  ];
  const merged = mergeSystemCategories(legacyCategories);
  assert.ok(merged.some((c) => c.id === 'savings_deposit' && c.flow === 'expense' && c.isBuiltIn));
  assert.ok(merged.some((c) => c.id === 'savings_withdrawal' && c.flow === 'income' && c.isBuiltIn));
  assert.ok(!merged.some((c) => c.id === 'savings_spend'), 'savings_spend is hidden from selector dropdown');
  assert.ok(merged.some((c) => c.id === 'cat-custom'));
  assert.equal(merged.filter((c) => c.id === 'income').length, 1);
});

test('syncSavingsGoalsWithEntries and getSavingsSummary track deposits, Option A withdrawals, Option B savings purchases, deletions, and clamping', () => {
  assert.equal(MAX_SAVINGS_GOALS, 10);

  const goals: SavingsGoal[] = [
    {
      id: 'g-1',
      name: 'Emergency Fund',
      targetAmount: 10000,
      initialAmount: 2000,
      currentAmount: 2000,
      targetDate: '2026-12-31',
    },
    {
      id: 'g-2',
      name: 'New Freezer',
      targetAmount: 20000,
      initialAmount: 5000,
      currentAmount: 5000,
    },
  ];

  const deposit1: BudgetEntry = {
    id: 'sd-1',
    dateLabel: '2026-11-28',
    category: 'savings_deposit',
    description: 'Daily stash for Emergency Fund',
    amount: 1500,
    savingsGoalId: 'g-1',
  };

  const withdrawalOptionA: BudgetEntry = {
    id: 'sw-1',
    dateLabel: '2026-11-28',
    category: 'savings_withdrawal',
    description: 'Return cash to till',
    amount: 400,
    savingsGoalId: 'g-1',
    savingsDestination: 'return_to_cash',
  };

  const purchaseOptionB: BudgetEntry = {
    id: 'ss-1',
    dateLabel: '2026-11-28',
    category: 'savings_spend',
    description: 'Buy rice bags from savings',
    amount: 600,
    savingsGoalId: 'g-1',
    savingsDestination: 'spend_from_savings',
  };

  // Deposit increases Emergency Fund from 2000 -> 3500
  const afterDeposit = syncSavingsGoalsWithEntries(goals, [deposit1]);
  assert.equal(afterDeposit[0].currentAmount, 3500);
  assert.equal(afterDeposit[1].currentAmount, 5000);

  const summary = getSavingsSummary(afterDeposit);
  assert.equal(summary.goalCount, 2);
  assert.equal(summary.totalSaved, 8500);
  assert.equal(summary.totalTarget, 30000);
  assert.equal(summary.percentComplete, 28);

  // Option A withdrawal + Option B savings purchase both reduce Emergency Fund: 3500 - 400 - 600 = 2500
  const afterBoth = syncSavingsGoalsWithEntries(afterDeposit, [
    deposit1,
    withdrawalOptionA,
    purchaseOptionB,
  ]);
  assert.equal(afterBoth[0].currentAmount, 2500);

  // Deleting deposit restores base minus withdrawals/spends (2000 - 400 - 600 = 1000)
  const afterDeleteDeposit = syncSavingsGoalsWithEntries(afterBoth, [
    withdrawalOptionA,
    purchaseOptionB,
  ]);
  assert.equal(afterDeleteDeposit[0].currentAmount, 1000);

  // Over-withdrawal clamps cleanly at 0
  const hugeWithdrawal: BudgetEntry = {
    id: 'sw-2',
    dateLabel: '2026-11-28',
    category: 'savings_withdrawal',
    description: 'Full cash out',
    amount: 9000,
    savingsGoalId: 'g-1',
  };
  const clamped = syncSavingsGoalsWithEntries(goals, [hugeWithdrawal]);
  assert.equal(clamped[0].currentAmount, 0);
});

test('calculateLedgerSummary, sparklines, breakdown slices, day breakdown, and getEntryDisplayInfo implement business-funded savings and Option A/B', () => {
  const goals: SavingsGoal[] = [
    { id: 'g-1', name: 'Emergency Fund', targetAmount: 10000, currentAmount: 1300 },
  ];
  const entries: BudgetEntry[] = [
    { id: '1', dateLabel: '2026-11-28', category: 'income', description: 'Store sales', amount: 8000 },
    { id: '2', dateLabel: '2026-11-28', category: 'inventory', description: 'Supplies', amount: 2000 },
    { id: '3', dateLabel: '2026-11-28', category: 'savings_deposit', description: 'Emergency stash', amount: 1000, savingsGoalId: 'g-1' },
    { id: '4', dateLabel: '2026-11-28', category: 'savings_withdrawal', description: 'Return to cash', amount: 300, savingsGoalId: 'g-1', savingsDestination: 'return_to_cash' },
    { id: '5', dateLabel: '2026-11-28', category: 'savings_spend', description: 'Buy display shelf', amount: 500, savingsGoalId: 'g-1', savingsDestination: 'spend_from_savings' },
  ];

  const summary = calculateLedgerSummary(entries, [], emptyProposed, 'all_time', '', DEFAULT_CATEGORIES, {
    useRecordedLoansOnly: true,
  });

  assert.equal(summary.totalIncome, 8000);
  assert.equal(summary.inventoryCosts, 2000);
  assert.equal(summary.operatingExpenses, 0);
  assert.equal(summary.savingsDepositsFromLedger, 1000);
  assert.equal(summary.savingsWithdrawalsFromLedger, 300);
  assert.equal(summary.savingsSpendFromLedger, 500);
  // 8000 sales - 2000 supplies - 1000 deposit (Money Out) + 300 Option A return (Money In) = 5300 (Option B 500 does NOT touch Money Left Over)
  assert.equal(summary.netSurplusAfterHouseholdAndLoans, 5300);

  const spark = buildSummarySparklines(entries, '2026-11-28', DEFAULT_CATEGORIES, 7);
  assert.equal(spark.surplus[6], 5300);

  const day = getDayBreakdown('2026-11-28', entries, DEFAULT_CATEGORIES, {});
  assert.equal(day.incomeTotal, 8300); // 8000 sales + 300 Option A return
  assert.equal(day.expenseTotal, 3000); // 2000 supplies + 1000 deposit (Option B excluded)
  assert.equal(day.netTotal, 5300);
  assert.equal(day.entries.length, 5); // Option B still appears in day entries list

  const slices = buildMoneyBreakdownSlices(entries, DEFAULT_CATEGORIES, summary, 5);
  assert.ok(!slices.some((s) => s.id === 'savings_withdrawal'), 'Option A Savings Withdrawal is Money In, not an outflow slice');
  assert.ok(!slices.some((s) => s.id === 'savings_spend'), 'Option B Savings Purchase does not count as Money Out slice');
  const depositSlice = slices.find((s) => s.id === 'savings_deposit');
  assert.ok(depositSlice, 'Savings Deposit appears as a Money Out slice');
  assert.equal(depositSlice.amount, 1000);
  const surplusSlice = slices.find((s) => s.id === 'surplus');
  assert.equal(surplusSlice?.amount, 5300);

  const optionBDisplay = getEntryDisplayInfo(entries[4], DEFAULT_CATEGORIES, [], goals);
  assert.equal(optionBDisplay.isSavingsPurchase, true);
  assert.equal(optionBDisplay.categoryLabel, 'Savings Purchase');
  assert.equal(optionBDisplay.linkedLabel, 'Emergency Fund');
  assert.equal(optionBDisplay.amountPrefix, '');
  assert.equal(optionBDisplay.amountSuffix, ' (from savings)');

  const depositOnlySummary = calculateLedgerSummary(
    [{ id: 'sd', dateLabel: '2026-11-28', category: 'savings_deposit', description: 'Deposit', amount: 500, savingsGoalId: 'g-1' }],
    [],
    emptyProposed,
    'all_time',
    '',
    DEFAULT_CATEGORIES,
    { useRecordedLoansOnly: true },
  );
  assert.equal(depositOnlySummary.netSurplusAfterHouseholdAndLoans, -500);
  assert.equal(
    getFriendlyPeriodStatusText(depositOnlySummary, 'all_time', 1),
    'No sales logged up to this date',
  );
});

test('parseChatTransaction handles savings deposit, savings withdrawal without two-option destination, and does not misclassify regular spend', () => {
  const deposit = parseChatTransaction('500 savings deposit', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(deposit);
  assert.equal(deposit.amount, 500);
  assert.deepEqual(deposit.matchedCategories.map((c) => c.id), ['savings_deposit']);

  const aliasSave = parseChatTransaction('300 deposit emergency fund', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(aliasSave);
  assert.deepEqual(aliasSave.matchedCategories.map((c) => c.id), ['savings_deposit']);

  const withdraw = parseChatTransaction('400 withdraw freezer', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(withdraw);
  assert.deepEqual(withdraw.matchedCategories.map((c) => c.id), ['savings_withdrawal']);
  assert.equal(withdraw.suggestedSavingsDestination, undefined);

  const spendFromSavings = parseChatTransaction('500 spend savings for shelf', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(spendFromSavings);
  assert.deepEqual(
    spendFromSavings.matchedCategories.map((c) => c.id),
    ['household', 'savings_deposit', 'savings_withdrawal'],
  );
  assert.equal(spendFromSavings.suggestedSavingsDestination, undefined);

  const suppliesSpend = parseChatTransaction('500 spent on rice supplies', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(suppliesSpend);
  assert.deepEqual(suppliesSpend.matchedCategories.map((c) => c.id), ['inventory']);

  const ambiguous = parseChatTransaction('500 savings', DEFAULT_CATEGORIES, '2026-11-28');
  assert.ok(ambiguous);
  assert.deepEqual(
    ambiguous.matchedCategories.map((c) => c.id),
    ['savings_deposit', 'savings_withdrawal'],
  );

  assert.equal(
    validateAdvisorRequest({
      entries: [],
      loans: [],
      savingsGoals: [{ id: 'g1', name: 'Emergency', targetAmount: 5000, currentAmount: 1000 }],
    }).valid,
    true,
  );
});

test('validateTransactionLinks enforces loan checks, active goal checks, goal balance cap, and Money Left Over deposit cap', () => {
  const paidOffLoan: LoanObligation = {
    id: 'l-paid',
    lenderName: 'Paid MFI',
    remainingBalance: 0,
    paymentPerPeriod: 500,
    cadence: 'weekly',
    interestNote: '',
  };
  const activeLoan: LoanObligation = {
    id: 'l-active',
    lenderName: 'Active Coop',
    remainingBalance: 2500,
    paymentPerPeriod: 500,
    cadence: 'weekly',
    interestNote: '',
  };
  const goal: SavingsGoal = {
    id: 'g-1',
    name: 'Emergency Fund',
    targetAmount: 10000,
    currentAmount: 1000,
  };
  const closedGoal: SavingsGoal = {
    id: 'g-closed',
    name: 'Completed Freezer',
    targetAmount: 5000,
    currentAmount: 0,
    status: 'closed',
    closedAt: '2026-11-28',
  };
  const entriesWithCash: BudgetEntry[] = [
    { id: 'e-sale', dateLabel: '2026-11-28', category: 'income', description: 'Sales', amount: 2500 },
    { id: 'e-exp', dateLabel: '2026-11-28', category: 'operating', description: 'Power bill', amount: 500 },
  ]; // Available Money Left Over = 2000

  // No active loans blocks loan_payment
  const noLoanRes = validateTransactionLinks({
    categoryId: 'loan_payment',
    loans: [paidOffLoan],
    savingsGoals: [goal],
  });
  assert.equal(noLoanRes.valid, false);
  assert.equal(noLoanRes.missingTarget, 'loan');

  // Active loan requires selection, passes when selected
  assert.equal(
    validateTransactionLinks({
      categoryId: 'loan_payment',
      loans: [activeLoan],
      savingsGoals: [],
      selectedLoanId: '',
    }).valid,
    false,
  );
  assert.equal(
    validateTransactionLinks({
      categoryId: 'loan_payment',
      loans: [activeLoan],
      savingsGoals: [],
      selectedLoanId: 'l-active',
    }).valid,
    true,
  );

  // No active savings goals blocks both savings_deposit and savings_withdrawal
  const noGoalDeposit = validateTransactionLinks({
    categoryId: 'savings_deposit',
    loans: [activeLoan],
    savingsGoals: [closedGoal],
    selectedSavingsGoalId: 'g-closed',
  });
  assert.equal(noGoalDeposit.valid, false);
  assert.equal(noGoalDeposit.missingTarget, 'savings_goal');

  const noGoalWithdraw = validateTransactionLinks({
    categoryId: 'savings_withdrawal',
    loans: [activeLoan],
    savingsGoals: [],
  });
  assert.equal(noGoalWithdraw.valid, false);
  assert.equal(noGoalWithdraw.missingTarget, 'savings_goal');

  // Closed goal cannot accept transfers even when active goals exist
  const closedGoalTransfer = validateTransactionLinks({
    categoryId: 'savings_deposit',
    loans: [],
    savingsGoals: [goal, closedGoal],
    selectedSavingsGoalId: 'g-closed',
    amount: 200,
    entries: entriesWithCash,
  });
  assert.equal(closedGoalTransfer.valid, false);
  assert.equal(closedGoalTransfer.missingTarget, 'savings_goal');

  // Deposit exceeding Money Left Over (2000) is blocked
  const overDeposit = validateTransactionLinks({
    categoryId: 'savings_deposit',
    loans: [],
    savingsGoals: [goal],
    selectedSavingsGoalId: 'g-1',
    amount: 2500,
    entries: entriesWithCash,
    entryDate: '2026-11-28',
    currency: 'PHP',
  });
  assert.equal(overDeposit.valid, false);
  assert.equal(overDeposit.missingTarget, 'savings_deposit_funds');

  // Deposit <= Money Left Over passes
  assert.equal(
    validateTransactionLinks({
      categoryId: 'savings_deposit',
      loans: [],
      savingsGoals: [goal],
      selectedSavingsGoalId: 'g-1',
      amount: 1500,
      entries: entriesWithCash,
      entryDate: '2026-11-28',
      currency: 'PHP',
    }).valid,
    true,
  );

  // Withdrawal exceeding goal saved balance (1000) is blocked
  const overWithdraw = validateTransactionLinks({
    categoryId: 'savings_withdrawal',
    loans: [],
    savingsGoals: [goal],
    selectedSavingsGoalId: 'g-1',
    amount: 1200,
    currency: 'PHP',
  });
  assert.equal(overWithdraw.valid, false);
  assert.equal(overWithdraw.missingTarget, 'savings_goal_balance');

  // Valid withdrawal within goal balance passes directly without requiring a separate destination picker
  assert.equal(
    validateTransactionLinks({
      categoryId: 'savings_withdrawal',
      loans: [],
      savingsGoals: [goal],
      selectedSavingsGoalId: 'g-1',
      amount: 800,
    }).valid,
    true,
  );

  // Regular categories pass without loans or goals
  assert.equal(
    validateTransactionLinks({
      categoryId: 'income',
      loans: [],
      savingsGoals: [],
    }).valid,
    true,
  );
});

test('canDeleteSavingsGoal blocks deletion when saved balance > 0 and allows when 0', () => {
  const fundedGoal: SavingsGoal = {
    id: 'g-funded',
    name: 'Emergency Fund',
    targetAmount: 10000,
    currentAmount: 1500,
  };
  const blocked = canDeleteSavingsGoal(fundedGoal, 'PHP');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reason?.toLowerCase().includes('withdraw'));

  const emptyGoal: SavingsGoal = {
    id: 'g-empty',
    name: 'Old Goal',
    targetAmount: 5000,
    currentAmount: 0,
  };
  assert.equal(canDeleteSavingsGoal(emptyGoal, 'PHP').allowed, true);
});

test('paginateItems slices 5 rows per page and clamps cleanly on shrinking lists', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f'];
  const page1 = paginateItems(items, 1, 5);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.currentPage, 1);
  assert.deepEqual(page1.items, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(page1.startIndex, 0);
  assert.equal(page1.endIndex, 5);

  const page2 = paginateItems(items, 2, 5);
  assert.equal(page2.currentPage, 2);
  assert.deepEqual(page2.items, ['f']);

  // Deleting 'f' leaves 5 items -> requesting page 2 automatically clamps back to page 1
  const afterDelete = paginateItems(items.slice(0, 5), 2, 5);
  assert.equal(afterDelete.totalPages, 1);
  assert.equal(afterDelete.currentPage, 1);
  assert.deepEqual(afterDelete.items, ['a', 'b', 'c', 'd', 'e']);

  // Empty array stays safe at Page 1 of 1
  const empty = paginateItems([], 3, 5);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.currentPage, 1);
  assert.deepEqual(empty.items, []);
});

test('getLoanPaymentHistory lists loan payments newest-first and tags deleted loans', () => {
  const activeLoans: LoanObligation[] = [
    {
      id: 'l-1',
      lenderName: 'Community Lending',
      remainingBalance: 5000,
      paymentPerPeriod: 1000,
      cadence: 'weekly',
      interestNote: '',
    },
  ];
  const entries: BudgetEntry[] = [
    {
      id: 'e-1',
      dateLabel: '2026-11-20',
      category: 'loan_payment',
      description: 'Payment to Old Coop',
      amount: 800,
      loanId: 'l-deleted',
      loanName: 'Old Coop',
    },
    {
      id: 'e-2',
      dateLabel: '2026-11-25',
      category: 'income',
      description: 'Store sales',
      amount: 4000,
    },
    {
      id: 'e-3',
      dateLabel: '2026-11-27',
      category: 'loan_payment',
      description: 'Weekly installment',
      amount: 1000,
      loanId: 'l-1',
    },
  ];

  const history = getLoanPaymentHistory(entries, activeLoans);
  assert.equal(history.length, 2);
  assert.equal(history[0].entry.id, 'e-3');
  assert.equal(history[0].lenderLabel, 'Community Lending');
  assert.equal(history[0].isLoanRemoved, false);

  assert.equal(history[1].entry.id, 'e-1');
  assert.equal(history[1].lenderLabel, 'Old Coop');
  assert.equal(history[1].isLoanRemoved, true);
});

test('hasPendingChatTransaction detects confirming and needs_category transactions only', () => {
  assert.equal(hasPendingChatTransaction([]), false);
  assert.equal(
    hasPendingChatTransaction([{ tx: { status: 'saved' } }, { tx: { status: 'cancelled' } }]),
    false,
  );
  assert.equal(
    hasPendingChatTransaction([{ tx: { status: 'saved' } }, { tx: { status: 'confirming' } }]),
    true,
  );
  assert.equal(
    hasPendingChatTransaction([{ tx: { status: 'needs_category' } }]),
    true,
  );
});

test('isGeneralCapabilityQuestion detects general capability questions without hijacking store-number queries', () => {
  assert.equal(isGeneralCapabilityQuestion('What can you advise with money?'), true);
  assert.equal(isGeneralCapabilityQuestion('What can you help me with?'), true);
  assert.equal(isGeneralCapabilityQuestion('How can you help my store?'), true);
  assert.equal(isGeneralCapabilityQuestion('What can Zard do?'), true);

  assert.equal(isGeneralCapabilityQuestion('How much cash is left over?'), false);
  assert.equal(isGeneralCapabilityQuestion('Can I afford a new loan right now?'), false);
  assert.equal(isGeneralCapabilityQuestion('What should I do with my savings goal?'), false);
  assert.equal(isGeneralCapabilityQuestion(''), false);
});

test('expandReminderOccurrences handles one-time, weekly, monthly, monthly_days (with Feb clamping), end limits, skippedDates, and alerts', () => {
  const twiceMonthly: CalendarReminder = {
    id: 'rem-rent',
    title: 'Payroll / Supplier Split',
    amount: 2500,
    categoryId: 'operating',
    startDate: '2026-01-15',
    leadDays: 3,
    recurrence: 'monthly_days',
    monthlyDays: [15, 30],
    endCondition: 'after_count',
    maxOccurrences: 4,
    completedDates: ['2026-01-30'],
    skippedDates: ['2026-02-15'],
    createdAt: '2026-01-10',
  };

  assert.equal(formatRecurrenceLabel(twiceMonthly), 'Monthly on 15th & 30th');

  // Range covers Jan 15 -> Mar 31, 2026 (2026 is non-leap, so Feb 30 clamps to 2026-02-28!)
  const occurrences = expandReminderOccurrences(
    [twiceMonthly],
    '2026-01-01',
    '2026-03-31',
    '2026-02-26',
  );
  assert.deepEqual(
    occurrences.map((o) => ({ date: o.occurrenceDate, status: o.status })),
    [
      { date: '2026-01-15', status: 'overdue' },
      { date: '2026-01-30', status: 'paid' },
      // 2026-02-15 was skipped! Still counts toward total generated before clamping check, 4th occurrence is 2026-02-28
      { date: '2026-02-28', status: 'upcoming' },
    ],
  );

  // Due alerts on 2026-02-26 (leadDays=3 catches 2026-02-28 = 2 days away, plus unpaid overdue 2026-01-15)
  const alerts = getDueRemindersAlertList([twiceMonthly], '2026-02-26');
  assert.ok(alerts.some((a) => a.occurrenceDate === '2026-02-28' && a.daysUntilDue === 2));

  const weeklyRem: CalendarReminder = {
    id: 'rem-weekly',
    title: 'Ice Delivery Bill',
    amount: 400,
    startDate: '2026-11-01',
    leadDays: 1,
    recurrence: 'weekly',
    endCondition: 'on_date',
    endDate: '2026-11-16',
    completedDates: [],
    createdAt: '2026-11-01',
  };
  const weeklyOcc = expandReminderOccurrences(
    [weeklyRem],
    '2026-11-01',
    '2026-11-30',
    '2026-11-14',
  );
  assert.deepEqual(
    weeklyOcc.map((o) => o.occurrenceDate),
    ['2026-11-01', '2026-11-08', '2026-11-15'],
  );

  // On 2026-11-14, 2026-11-15 is due tomorrow (leadDays: 1 -> inAlertWindow = true)
  const weeklyAlerts = getDueRemindersAlertList([weeklyRem], '2026-11-14');
  assert.ok(weeklyAlerts.some((a) => a.occurrenceDate === '2026-11-15' && a.urgencyLabel === 'Due tomorrow'));
});

test('getConciseReminderBadge and sortDayReminderOccurrences map statuses and prioritize actionable bills', () => {
  const baseRem: CalendarReminder = {
    id: 'r-1',
    title: 'Rent',
    amount: 3000,
    startDate: '2026-12-03',
    leadDays: 3,
    recurrence: 'monthly',
    endCondition: 'never',
    completedDates: [],
    createdAt: '2026-12-01',
  };

  const dueTodayOcc = expandReminderOccurrences([baseRem], '2026-12-03', '2026-12-03', '2026-12-03')[0];
  assert.deepEqual(getConciseReminderBadge(dueTodayOcc), { label: 'Due today', tone: 'due_today' });

  const upcomingOcc = expandReminderOccurrences([baseRem], '2026-12-03', '2026-12-03', '2026-12-01')[0];
  assert.deepEqual(getConciseReminderBadge(upcomingOcc), { label: 'Upcoming', tone: 'upcoming' });

  const overdueOcc = expandReminderOccurrences([baseRem], '2026-12-03', '2026-12-03', '2026-12-05')[0];
  assert.deepEqual(getConciseReminderBadge(overdueOcc), { label: 'Overdue', tone: 'overdue' });

  const paidRem: CalendarReminder = { ...baseRem, id: 'r-2', title: 'Alpha Paid', completedDates: ['2026-12-03'] };
  const paidOcc = expandReminderOccurrences([paidRem], '2026-12-03', '2026-12-03', '2026-12-03')[0];
  assert.deepEqual(getConciseReminderBadge(paidOcc), { label: 'Paid', tone: 'paid' });

  const sorted = sortDayReminderOccurrences([paidOcc, dueTodayOcc]);
  assert.deepEqual(
    sorted.map((o) => o.reminder.title),
    ['Rent', 'Alpha Paid'],
  );
});

test('buildGoalBalancePreview computes live Before/After balances and overflow checks for deposit and withdraw', () => {
  const depositValid = buildGoalBalancePreview({
    mode: 'deposit',
    amount: 600,
    availableMoneyLeftOver: 1500,
    currentGoalSaved: 200,
    goalTarget: 1000,
  });
  assert.equal(depositValid.moneyLeftOverBefore, 1500);
  assert.equal(depositValid.moneyLeftOverAfter, 900);
  assert.equal(depositValid.goalSavedBefore, 200);
  assert.equal(depositValid.goalSavedAfter, 800);
  assert.equal(depositValid.goalPercentAfter, 80);
  assert.equal(depositValid.exceedsAvailable, false);

  const depositTooHigh = buildGoalBalancePreview({
    mode: 'deposit',
    amount: 2000,
    availableMoneyLeftOver: 1500,
    currentGoalSaved: 200,
    goalTarget: 1000,
  });
  assert.equal(depositTooHigh.moneyLeftOverAfter, -500);
  assert.equal(depositTooHigh.exceedsAvailable, true);

  const withdrawValid = buildGoalBalancePreview({
    mode: 'withdraw',
    amount: 250,
    availableMoneyLeftOver: 900,
    currentGoalSaved: 600,
    goalTarget: 1000,
  });
  assert.equal(withdrawValid.moneyLeftOverBefore, 900);
  assert.equal(withdrawValid.moneyLeftOverAfter, 1150);
  assert.equal(withdrawValid.goalSavedBefore, 600);
  assert.equal(withdrawValid.goalSavedAfter, 350);
  assert.equal(withdrawValid.goalPercentAfter, 35);
  assert.equal(withdrawValid.exceedsAvailable, false);

  const withdrawTooHigh = buildGoalBalancePreview({
    mode: 'withdraw',
    amount: 700,
    availableMoneyLeftOver: 900,
    currentGoalSaved: 600,
    goalTarget: 1000,
  });
  assert.equal(withdrawTooHigh.exceedsAvailable, true);
});

test('canCloseSavingsGoal, getActiveSavingsGoals, getClosedSavingsGoals, and getSavingsSummary enforce goal closure rules', () => {
  const inProgress: SavingsGoal = {
    id: 'g-1',
    name: 'Emergency Fund',
    targetAmount: 1000,
    currentAmount: 800,
  };
  const reached: SavingsGoal = {
    id: 'g-2',
    name: 'Display Rack',
    targetAmount: 1000,
    currentAmount: 1000,
  };
  const alreadyClosed: SavingsGoal = {
    id: 'g-3',
    name: 'Old Freezer',
    targetAmount: 2000,
    currentAmount: 0,
    status: 'closed',
    closedAt: '2026-11-28',
  };

  assert.equal(canCloseSavingsGoal(inProgress), false);
  assert.equal(canCloseSavingsGoal(reached), true);
  assert.equal(canCloseSavingsGoal(alreadyClosed), false);

  const allGoals = [inProgress, reached, alreadyClosed];
  assert.deepEqual(
    getActiveSavingsGoals(allGoals).map((g) => g.id),
    ['g-1', 'g-2'],
  );
  assert.deepEqual(
    getClosedSavingsGoals(allGoals).map((g) => g.id),
    ['g-3'],
  );

  const summary = getSavingsSummary(allGoals);
  assert.equal(summary.goalCount, 2);
  assert.equal(summary.closedCount, 1);
  assert.equal(summary.totalSaved, 1800);
  assert.equal(summary.totalTarget, 2000);
  assert.equal(summary.percentComplete, 90);
});





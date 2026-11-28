import type {
  BudgetCadence,
  BudgetEntry,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  ProposedLoan,
  SavingsGoal,
} from '../types/advisor.ts';
import { DEFAULT_CATEGORIES, offsetIsoDate } from '../utils/finance.ts';

export interface StoreWorkspaceData {
  businessName: string;
  cadence: BudgetCadence;
  currency: CurrencyCode;
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
  dailyNotes: Record<string, string>;
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  proposedLoan: ProposedLoan;
  rawNotes: string;
  userQuestion: string;
}

export function createSampleStoreData(now = new Date()): StoreWorkspaceData {
  const todayIso = offsetIsoDate(0, now);
  const minus2Iso = offsetIsoDate(-2, now);
  return {
    businessName: 'My Corner Store & Food Stall',
    cadence: 'weekly',
    currency: 'PHP',
    categories: [...DEFAULT_CATEGORIES],
    dailyNotes: {
      [minus2Iso]: 'Heavy rain slowed down afternoon walk-ins; kept cash box balanced.',
      [todayIso]: 'Busy weekend market morning—stocking extra cooking oil tomorrow.',
    },
    entries: [
      {
        id: 'sample-1',
        dateLabel: offsetIsoDate(-3, now),
        category: 'income',
        description: 'Weekday store & cooked meal sales',
        amount: 6850,
      },
      {
        id: 'sample-2',
        dateLabel: todayIso,
        category: 'income',
        description: 'Weekend market rush sales',
        amount: 8400,
      },
      {
        id: 'sample-3',
        dateLabel: offsetIsoDate(-5, now),
        category: 'inventory',
        description: 'Rice, noodles, meat, vegetables, cooking oil',
        amount: 7100,
      },
      {
        id: 'sample-4',
        dateLabel: offsetIsoDate(-4, now),
        category: 'operating',
        description: 'Cooking gas refill, packaging, stall rent',
        amount: 2150,
      },
      {
        id: 'sample-5',
        dateLabel: minus2Iso,
        category: 'operating',
        description: 'Delivery tricycle fare & ice',
        amount: 650,
      },
      {
        id: 'sample-6',
        dateLabel: offsetIsoDate(-1, now),
        category: 'household',
        description: 'Family groceries, school fare, home power bill',
        amount: 2600,
      },
      {
        id: 'sample-7',
        dateLabel: offsetIsoDate(-1, now),
        category: 'loan_payment',
        description: 'Weekly community loan payment',
        amount: 1250,
        loanId: 'sample-loan-1',
      },
      {
        id: 'sample-8',
        dateLabel: todayIso,
        category: 'savings_deposit',
        description: 'Set aside for Emergency Fund',
        amount: 600,
        savingsGoalId: 'sample-goal-1',
      },
    ],
    loans: [
      {
        id: 'sample-loan-1',
        lenderName: 'Community Lending Group',
        initialBalance: 11250,
        remainingBalance: 10000,
        paymentPerPeriod: 1250,
        cadence: 'weekly',
        termMonths: 2,
        startDueDate: offsetIsoDate(-5, now),
        interestNote: '8 weeks left, 2.5% monthly fee',
        nextDueDate: offsetIsoDate(2, now),
      },
    ],
    savingsGoals: [
      {
        id: 'sample-goal-1',
        name: 'Emergency Fund',
        targetAmount: 15000,
        initialAmount: 4200,
        currentAmount: 4800,
        targetDate: offsetIsoDate(90, now),
      },
      {
        id: 'sample-goal-2',
        name: 'New Display Freezer',
        targetAmount: 22000,
        initialAmount: 7500,
        currentAmount: 7500,
        targetDate: offsetIsoDate(150, now),
      },
    ],
    proposedLoan: {
      enabled: true,
      principalAmount: 6000,
      paymentPerPeriod: 750,
      purpose: '',
    },
    rawNotes: '',
    userQuestion:
      'Can my store safely afford an extra ₱750 per week loan right now, or should I finish my current loan and grow my emergency savings first?',
  };
}

export const EMPTY_STORE_DATA: StoreWorkspaceData = {
  businessName: 'My Store',
  cadence: 'weekly',
  currency: 'PHP',
  categories: [...DEFAULT_CATEGORIES],
  dailyNotes: {},
  entries: [],
  loans: [],
  savingsGoals: [],
  proposedLoan: {
    enabled: false,
    principalAmount: 0,
    paymentPerPeriod: 0,
    purpose: '',
  },
  rawNotes: '',
  userQuestion: '',
};

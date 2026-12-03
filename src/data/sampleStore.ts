import type {
  BudgetCadence,
  BudgetEntry,
  CalendarReminder,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  ProposedLoan,
  SavingsGoal,
} from '../types/advisor.ts';
import { DEFAULT_CATEGORIES } from '../utils/finance.ts';

export interface StoreWorkspaceData {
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
}

export const EMPTY_STORE_DATA: StoreWorkspaceData = {
  businessName: 'My Store',
  cadence: 'all_time',
  currency: 'PHP',
  categories: [...DEFAULT_CATEGORIES],
  dailyNotes: {},
  entries: [],
  loans: [],
  savingsGoals: [],
  reminders: [],
  proposedLoan: {
    enabled: false,
    principalAmount: 0,
    paymentPerPeriod: 0,
    purpose: '',
  },
  rawNotes: '',
  userQuestion: '',
};

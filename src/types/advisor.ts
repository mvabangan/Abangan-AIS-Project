export type BudgetCadence = 'all_time' | 'daily' | 'weekly';

export type LoanCadence = 'daily' | 'weekly' | 'monthly';

export type CurrencyCode = 'PHP' | 'USD' | 'KES' | 'INR' | 'NGN';

export type TransactionFlow = 'income' | 'expense';

export type BuiltInEntryCategory =
  | 'income'
  | 'inventory'
  | 'operating'
  | 'household'
  | 'loan_payment'
  | 'savings_deposit'
  | 'savings_withdrawal';

export type EntryCategory = BuiltInEntryCategory | (string & {});

export interface CategoryDefinition {
  id: string;
  label: string;
  flow: TransactionFlow;
  isBuiltIn?: boolean;
  costBucket?:
    | 'inventory'
    | 'operating'
    | 'household'
    | 'loan_payment'
    | 'savings_deposit'
    | 'savings_withdrawal';
}

export interface BudgetEntry {
  id: string;
  dateLabel: string;
  category: EntryCategory;
  description: string;
  amount: number;
  loanId?: string;
  loanName?: string;
  savingsGoalId?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  initialAmount?: number;
  currentAmount: number;
  targetDate?: string;
}

export interface LoanObligation {
  id: string;
  lenderName: string;
  initialBalance?: number;
  remainingBalance: number;
  paymentPerPeriod: number;
  cadence: LoanCadence;
  termMonths?: number;
  startDueDate?: string;
  interestNote: string;
  nextDueDate?: string;
}

export type LoanInstallmentStatus = 'paid' | 'overdue' | 'upcoming';

export interface LoanInstallment {
  periodNumber: number;
  dueDate: string;
  scheduledAmount: number;
  amountPaid: number;
  shortfall: number;
  status: LoanInstallmentStatus;
}

export interface LoanScheduleSummary {
  totalLoan: number;
  remainingBalance: number;
  totalPaid: number;
  totalScheduled: number;
  paidInstallmentsCount: number;
  overdueInstallmentsCount: number;
  nextUnpaidDueDate?: string;
  installments: LoanInstallment[];
}

export interface ProposedLoan {
  enabled: boolean;
  principalAmount: number;
  paymentPerPeriod: number;
  purpose: string;
}

export interface LedgerSummary {
  totalIncome: number;
  inventoryCosts: number;
  operatingExpenses: number;
  householdDraw: number;
  loanPaymentsFromLedger: number;
  savingsDepositsFromLedger: number;
  savingsWithdrawalsFromLedger: number;
  scheduledLoanObligations: number;
  existingLoanPayments: number;
  netBusinessOperatingCashFlow: number;
  netSurplusAfterHouseholdAndLoans: number;
  debtToIncomePercent: number;
  debtServiceToOperatingCashFlowPercent: number;
  recommendedEmergencyBufferTarget: number;
  projectedLoanPaymentsWithNew: number;
  projectedDebtToIncomePercent: number;
  projectedSurplusWithNewLoan: number;
  safeBorrowingStatus: 'healthy' | 'caution' | 'strained' | 'insufficient_data';
  dataCompleteness: 'complete' | 'partial' | 'insufficient';
  missingDataNotes: string[];
}

export interface AdvisorActionStep {
  priority: string;
  action: string;
  rationale: string;
}

export interface AdvisorResponse {
  out_of_scope: boolean;
  scope_explanation: string;
  period_cadence: string;
  currency: string;
  executive_summary: string;
  calculated_metrics: {
    total_income: number;
    inventory_costs: number;
    operating_expenses: number;
    household_draw: number;
    existing_loan_payments: number;
    net_cash_flow_after_loans: number;
    debt_to_income_percent: number;
    recommended_emergency_buffer_target: number;
  };
  data_completeness: string;
  assumptions: string[];
  cash_flow_guidance: string;
  micro_loan_guidance: string;
  emergency_buffer_plan: string;
  action_steps: AdvisorActionStep[];
  disclaimer: string;
}

export interface AnalyzeRequestPayload {
  businessName: string;
  cadence: BudgetCadence;
  selectedDate?: string;
  currency: CurrencyCode;
  entries: BudgetEntry[];
  categories?: CategoryDefinition[];
  dailyNotes?: Record<string, string>;
  loans: LoanObligation[];
  savingsGoals?: SavingsGoal[];
  proposedLoan: ProposedLoan;
  rawNotes: string;
  userQuestion: string;
}

export type PetShopCategory = 'accessory' | 'backdrop';

export interface PetShopItem {
  id: string;
  name: string;
  category: PetShopCategory;
  price: number;
  description: string;
}

export interface ZardPetState {
  zardPoints: number;
  checkInStreak: number;
  lastCheckInDate: string | null;
  ownedPetItems: string[];
  equippedAccessoryId: string | null;
  equippedBackdropId: string | null;
  showPetOnChatBubble: boolean;
  showPetOnBrandLogo: boolean;
}


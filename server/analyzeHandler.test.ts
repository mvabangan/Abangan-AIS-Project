import test from 'node:test';
import assert from 'node:assert/strict';
import { ThinkingLevel } from '@google/genai';
import {
  CANDIDATE_MODELS,
  SYSTEM_INSTRUCTION,
  buildAdvisorPromptContext,
  buildAdvisorPromptText,
  buildGenerateContentConfig,
  formatSavingsGoalsForPrompt,
  processAnalyzeRequest,
  reconcileAdvisorResponseMetrics,
  sanitizeAnalyzePayload,
} from './analyzeHandler.ts';
import type { AdvisorResponse } from '../src/types/advisor.ts';

test('sanitizeAnalyzePayload defaults cadence to all_time and preserves valid cadences', () => {
  assert.equal(sanitizeAnalyzePayload({}).cadence, 'all_time');
  assert.equal(sanitizeAnalyzePayload({ cadence: 'all_time' }).cadence, 'all_time');
  assert.equal(sanitizeAnalyzePayload({ cadence: 'daily' }).cadence, 'daily');
  assert.equal(sanitizeAnalyzePayload({ cadence: 'weekly' }).cadence, 'weekly');
  assert.equal(sanitizeAnalyzePayload({ cadence: 'invalid' }).cadence, 'all_time');
});

test('SYSTEM_INSTRUCTION enforces business-funded savings cash-flow rule and weekly safe savings guidance', () => {
  assert.ok(SYSTEM_INSTRUCTION.includes('Savings Deposit = Money Out'));
  assert.ok(SYSTEM_INSTRUCTION.includes('Savings Withdrawal (or closing a reached Savings Goal) = Money In'));
  assert.ok(SYSTEM_INSTRUCTION.includes('ADDS back to Money Left Over'));
  assert.ok(SYSTEM_INSTRUCTION.includes('safely saved each week without hurting store needs'));
  assert.ok(SYSTEM_INSTRUCTION.includes('Even when cash flow or transaction entries are empty or zero'));
});

test('formatSavingsGoalsForPrompt computes remaining balance and preserves target date', () => {
  const formatted = formatSavingsGoalsForPrompt([
    {
      id: 'g-1',
      name: 'New Display Freezer',
      targetAmount: 15000,
      currentAmount: 3500,
      targetDate: '2027-03-01',
    },
    {
      id: 'g-2',
      name: 'Completed Fund',
      targetAmount: 5000,
      currentAmount: 6000,
    },
  ]);

  assert.equal(formatted.length, 2);
  assert.equal(formatted[0].remainingAmount, 11500);
  assert.equal(formatted[0].targetDate, '2027-03-01');
  assert.equal(formatted[1].remainingAmount, 0);
  assert.equal(formatted[1].targetDate, undefined);
});

test('buildAdvisorPromptText enforces savings goal awareness even when cash flow is absent or zero', () => {
  const payload = sanitizeAnalyzePayload({
    businessName: "MaVe's Store",
    cadence: 'all_time',
    selectedDate: '2026-11-28',
    currency: 'PHP',
    entries: [],
    loans: [],
    savingsGoals: [
      {
        id: 'g-emergency',
        name: 'Emergency Fund',
        targetAmount: 10000,
        currentAmount: 2500,
        targetDate: '2027-01-31',
      },
    ],
    userQuestion: 'How much should I save each week to hit my Emergency Fund goal?',
  });

  const prompt = buildAdvisorPromptText(payload, '2026-11-28');
  assert.ok(prompt.includes('Emergency Fund'));
  assert.ok(prompt.includes('2500 PHP of 10000 PHP target (7500 PHP remaining, target date 2027-01-31)'));
  assert.ok(prompt.includes('0.00 remaining'));
  assert.ok(prompt.includes('sales and expense entries are needed to calculate a safe savings contribution schedule'));
});

test('buildAdvisorPromptContext treats Savings Deposit as Money Out and includes live balance & goal progress', () => {
  const payload = sanitizeAnalyzePayload({
    businessName: "MaVe's Store",
    cadence: 'all_time',
    selectedDate: '2026-11-29',
    currency: 'PHP',
    entries: [
      {
        id: 'e-dep-1',
        dateLabel: '2026-11-29',
        category: 'savings_deposit',
        description: 'Initial deposit to Emergency Fund',
        amount: 1000,
        savingsGoalId: 'g-emergency',
      },
    ],
    loans: [],
    savingsGoals: [
      {
        id: 'g-emergency',
        name: 'Emergency Fund',
        targetAmount: 5000,
        currentAmount: 1000,
      },
    ],
    userQuestion: 'How much cash is left over and how much can I save each week?',
  });

  const { promptText, summary } = buildAdvisorPromptContext(payload, '2026-11-29');
  assert.equal(summary.savingsDepositsFromLedger, 1000);
  assert.equal(summary.netSurplusAfterHouseholdAndLoans, -1000);
  assert.ok(promptText.includes('Savings Deposits Set Aside to Goals (Money Out — DEDUCTS from Money Left Over): 1000.00 PHP'));
  assert.ok(promptText.includes('Current Money Left Over (Exact Live Balance): -1000.00 PHP'));
  assert.ok(!promptText.includes('is currently absent or zero'));
  assert.ok(promptText.includes('1000 PHP of 5000 PHP target (4000 PHP remaining)'));
});

test('buildAdvisorPromptContext matches dashboard Money Left Over across sales, expenses, deposit, savings withdrawal, legacy spend, and due reminders', () => {
  const payload = sanitizeAnalyzePayload({
    businessName: "MaVe's Store",
    cadence: 'all_time',
    selectedDate: '2026-11-29',
    currency: 'PHP',
    entries: [
      { id: '1', dateLabel: '2026-11-29', category: 'income', description: 'Daily sales', amount: 4000 },
      { id: '2', dateLabel: '2026-11-29', category: 'inventory', description: 'Restock', amount: 1200 },
      { id: '3', dateLabel: '2026-11-29', category: 'operating', description: 'Electricity', amount: 300 },
      { id: '4', dateLabel: '2026-11-29', category: 'savings_deposit', description: 'Deposit', amount: 500, savingsGoalId: 'g1' },
      { id: '5', dateLabel: '2026-11-29', category: 'savings_withdrawal', description: 'Return to cash', amount: 200, savingsGoalId: 'g1', savingsDestination: 'return_to_cash' },
      { id: '6', dateLabel: '2026-11-29', category: 'savings_spend', description: 'Freezer downpayment', amount: 150, savingsGoalId: 'g1', savingsDestination: 'spend_from_savings' },
    ],
    loans: [
      {
        id: 'loan-1',
        lenderName: 'Co-op',
        remainingBalance: 3000,
        paymentPerPeriod: 500,
        cadence: 'weekly',
        interestNote: '2%',
      },
    ],
    savingsGoals: [
      { id: 'g1', name: 'Freezer', targetAmount: 10000, currentAmount: 150 },
      { id: 'g2', name: 'Closed Stall Upgrade', targetAmount: 2000, currentAmount: 0, status: 'closed', closedAt: '2026-11-20' },
    ],
    reminders: [
      {
        id: 'rem-1',
        title: 'Pay Electricity Bill',
        amount: 850,
        startDate: '2026-11-30',
        leadDays: 3,
        recurrence: 'monthly',
        endCondition: 'never',
        completedDates: [],
        createdAt: '2026-11-20',
      },
    ],
  });

  const { promptText, summary, formattedGoals } = buildAdvisorPromptContext(payload, '2026-11-29');
  // 4000 sales - 1200 supplies - 300 bills - 0 recorded loan - 500 deposit + 200 withdrawal = 2200 (legacy 150 savings_spend does not touch Money Left Over)
  assert.equal(summary.existingLoanPayments, 0);
  assert.equal(summary.scheduledLoanObligations, 500);
  assert.equal(summary.savingsSpendFromLedger, 150);
  assert.equal(summary.netSurplusAfterHouseholdAndLoans, 2200);
  assert.equal(formattedGoals.length, 1);
  assert.equal(formattedGoals[0].id, 'g1');
  assert.ok(!promptText.includes('Closed Stall Upgrade'));
  assert.ok(promptText.includes('Current Money Left Over (Exact Live Balance): 2200.00 PHP'));
  assert.ok(promptText.includes('Savings Withdrawals Returned to Cash (Money In — ADDS to Money Left Over): 200.00 PHP'));
  assert.ok(promptText.includes('Historical Savings Purchases (Reduced Goal Balance ONLY — did NOT change Money Left Over): 150.00 PHP'));
  assert.ok(promptText.includes('Pay Electricity Bill (850.00 PHP) · 2026-11-30 · Due tomorrow · Monthly'));
  assert.ok(promptText.includes('Upcoming Scheduled Loan Obligations (store need to protect): 500.00 PHP'));
});

test('reconcileAdvisorResponseMetrics enforces deterministic Money Left Over and zeroes out-of-scope metrics', () => {
  const payload = sanitizeAnalyzePayload({
    businessName: "MaVe's Store",
    cadence: 'all_time',
    selectedDate: '2026-11-29',
    currency: 'PHP',
    entries: [
      { id: '1', dateLabel: '2026-11-29', category: 'income', description: 'Sales', amount: 3000 },
      { id: '2', dateLabel: '2026-11-29', category: 'savings_deposit', description: 'Saved cash', amount: 1500 },
    ],
  });
  const { summary } = buildAdvisorPromptContext(payload, '2026-11-29');

  const staleModelResponse: AdvisorResponse = {
    out_of_scope: false,
    scope_explanation: '',
    period_cadence: 'weekly',
    currency: 'USD',
    executive_summary: 'Short warm advice.',
    calculated_metrics: {
      total_income: 0,
      inventory_costs: 0,
      operating_expenses: 0,
      household_draw: 0,
      existing_loan_payments: 0,
      net_cash_flow_after_loans: 0,
      debt_to_income_percent: 0,
      recommended_emergency_buffer_target: 0,
    },
    data_completeness: 'partial',
    assumptions: [],
    cash_flow_guidance: 'Short cash guidance.',
    micro_loan_guidance: 'Short loan guidance.',
    emergency_buffer_plan: 'Short savings plan.',
    action_steps: [{ priority: 'High', action: 'Log sales', rationale: 'Helps set weekly savings.' }],
    disclaimer: 'Informational only.',
  };

  const reconciled = reconcileAdvisorResponseMetrics(staleModelResponse, summary, payload);
  assert.equal(reconciled.currency, 'PHP');
  assert.equal(reconciled.period_cadence, 'all_time');
  assert.equal(reconciled.calculated_metrics.net_cash_flow_after_loans, 1500);

  const outOfScope = reconcileAdvisorResponseMetrics(
    { ...staleModelResponse, out_of_scope: true, scope_explanation: 'Outside store scope.' },
    summary,
    payload,
  );
  assert.equal(outOfScope.calculated_metrics.net_cash_flow_after_loans, 0);
  assert.equal(outOfScope.data_completeness, 'insufficient');
  assert.deepEqual(outOfScope.action_steps, []);
});

test('buildAdvisorPromptText in all_time mode filters entries cumulatively up to selectedDate', () => {
  const payload = sanitizeAnalyzePayload({
    businessName: "MaVe's Store",
    cadence: 'all_time',
    selectedDate: '2026-11-25',
    currency: 'PHP',
    entries: [
      { id: '1', dateLabel: '2026-11-20', category: 'income', description: 'Past sales', amount: 3000 },
      { id: '2', dateLabel: '2026-11-25', category: 'inventory', description: 'Mid supplies', amount: 1000 },
      { id: '3', dateLabel: '2026-11-28', category: 'income', description: 'Future sales', amount: 5000 },
    ],
  });

  const prompt = buildAdvisorPromptText(payload, '2026-11-28');
  assert.ok(prompt.includes('Past sales'));
  assert.ok(prompt.includes('Mid supplies'));
  assert.ok(!prompt.includes('Future sales'));
  assert.ok(prompt.includes('"totalIncome": 3000'));
  assert.ok(prompt.includes('"netSurplusAfterHouseholdAndLoans": 2000'));
});

test('processAnalyzeRequest returns 400 on empty payload without requiring API key', async () => {
  const result = await processAnalyzeRequest({});
  assert.equal(result.status, 400);
  assert.ok('error' in result.body);
});

test('CANDIDATE_MODELS prioritizes gemini-3.5-flash-lite without gemini-2.5-flash and uses low thinking level', () => {
  assert.equal(CANDIDATE_MODELS[0], 'gemini-3.5-flash-lite');
  assert.ok(!(CANDIDATE_MODELS as readonly string[]).includes('gemini-2.5-flash'));
  const config = buildGenerateContentConfig();
  assert.equal(config.thinkingConfig?.thinkingLevel, ThinkingLevel.LOW);
  assert.equal(config.responseMimeType, 'application/json');
  assert.equal(config.systemInstruction, SYSTEM_INSTRUCTION);
});

test('buildAdvisorPromptText uses General Capability Overview mode for capability questions without forcing balance recitation', () => {
  const payload = sanitizeAnalyzePayload({
    businessName: "MaVe's Store",
    cadence: 'all_time',
    selectedDate: '2026-11-29',
    currency: 'PHP',
    entries: [
      { id: '1', dateLabel: '2026-11-29', category: 'income', description: 'Sales', amount: 1500 },
    ],
    savingsGoals: [
      { id: 'g1', name: 'Emergency Fund', targetAmount: 5000, currentAmount: 1000 },
    ],
    userQuestion: 'What can you advise with money?',
  });

  const prompt = buildAdvisorPromptText(payload, '2026-11-29');
  assert.ok(prompt.includes('Question Mode: General Capability Overview'));
  assert.ok(prompt.includes('Do NOT recite their current cash balance'));
  assert.ok(!prompt.includes('MUST reference explicitly in your reply'));
  assert.ok(SYSTEM_INSTRUCTION.includes('Answering General Capability Questions vs. Store Check-Ups'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SYSTEM_INSTRUCTION,
  buildAdvisorPromptText,
  formatSavingsGoalsForPrompt,
  processAnalyzeRequest,
  sanitizeAnalyzePayload,
} from './analyzeHandler.ts';

test('sanitizeAnalyzePayload defaults cadence to all_time and preserves valid cadences', () => {
  assert.equal(sanitizeAnalyzePayload({}).cadence, 'all_time');
  assert.equal(sanitizeAnalyzePayload({ cadence: 'all_time' }).cadence, 'all_time');
  assert.equal(sanitizeAnalyzePayload({ cadence: 'daily' }).cadence, 'daily');
  assert.equal(sanitizeAnalyzePayload({ cadence: 'weekly' }).cadence, 'weekly');
  assert.equal(sanitizeAnalyzePayload({ cadence: 'invalid' }).cadence, 'all_time');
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
  assert.ok(SYSTEM_INSTRUCTION.includes('Even when cash flow or transaction entries are empty or zero'));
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

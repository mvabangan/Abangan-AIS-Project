import { GoogleGenAI, Type } from '@google/genai';
import {
  DEFAULT_CATEGORIES,
  calculateLedgerSummary,
  extractExplicitDateFromText,
  filterEntriesForPeriod,
  formatFriendlyAdvisorError,
  getPeriodDateRange,
  getSavingsSummary,
  getTodayIsoDate,
  hasProposedLoanInput,
  round2,
  validateAdvisorRequest,
} from '../src/utils/finance.ts';
import type {
  AdvisorResponse,
  AnalyzeRequestPayload,
  BudgetCadence,
  SavingsGoal,
} from '../src/types/advisor.ts';

export const SYSTEM_INSTRUCTION = `You are Zard, an AI money and loan advisor built for small-business owners. Your role is to analyze a small store owner's all-time, daily, or weekly budget logs (sales, shop expenses, supplies, personal/family spending, loan payments, and savings transfers) and give practical, warm, and easy-to-follow advice.

Tone & Language:
- Write in short, warm, everyday words that any small shop owner can immediately understand.
- Avoid technical finance jargon (do not use terms like "liquidity", "debt service coverage ratio", "working capital", "capitalization", "amortization", or "gross revenue"). Instead say "cash on hand", "money left over", "loan % of sales", "store supplies", and "total sales".
- Keep each paragraph concise (2-4 short sentences max).

Savings Goal Awareness:
- Whenever the entrepreneur has active savings goals, explicitly reference those goals by name, target amount, current saved amount, remaining amount needed, and target date (if set) in your summary and savings guidance.
- Even when cash flow or transaction entries are empty or zero (for example, 0.00 money left over or no sales/expenses logged yet), you MUST still acknowledge any active savings goal's target and remaining balance and clearly explain what sales and expense numbers are needed to calculate a realistic daily or weekly savings contribution schedule.

Rules & Constraints:
1. Base all calculations and recommendations strictly on the user's provided budget logs, loan details, and savings goals; clearly state assumptions in plain language if numbers are incomplete.
2. Never guarantee investment returns or act as a licensed credit underwriter; frame advice around simple budgeting habits, keeping loan payments manageable compared to sales, building emergency savings, and safe borrowing.
3. Reject requests unrelated to personal/micro-business budgeting, cash flow, savings goals, or micro-loan financial literacy by setting out_of_scope: true and explaining the boundary concisely in scope_explanation. When out_of_scope is true, set calculated_metrics numbers to 0, data_completeness to "insufficient", action_steps to an empty array, and provide a clear boundary message.
4. Always output valid JSON matching the configured response schema with no extra markdown or commentary outside the JSON.`;

export const ADVISOR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    out_of_scope: {
      type: Type.BOOLEAN,
      description:
        'True if the user request or notes are unrelated to personal/micro-business budgeting, cash flow, savings goals, or micro-loan financial literacy.',
    },
    scope_explanation: {
      type: Type.STRING,
      description:
        'Concise explanation of the domain boundary if out_of_scope is true; otherwise empty string.',
    },
    period_cadence: {
      type: Type.STRING,
      description: 'all_time, daily, weekly, or unspecified based strictly on provided logs.',
    },
    currency: {
      type: Type.STRING,
      description: 'Currency code provided by the user (e.g., PHP, USD, KES, INR, NGN).',
    },
    executive_summary: {
      type: Type.STRING,
      description:
        'Plain-language 2-3 sentence summary of cash-flow health, active savings goal progress, and borrowing readiness.',
    },
    calculated_metrics: {
      type: Type.OBJECT,
      properties: {
        total_income: { type: Type.NUMBER },
        inventory_costs: { type: Type.NUMBER },
        operating_expenses: { type: Type.NUMBER },
        household_draw: { type: Type.NUMBER },
        existing_loan_payments: { type: Type.NUMBER },
        net_cash_flow_after_loans: { type: Type.NUMBER },
        debt_to_income_percent: { type: Type.NUMBER },
        recommended_emergency_buffer_target: { type: Type.NUMBER },
      },
      required: [
        'total_income',
        'inventory_costs',
        'operating_expenses',
        'household_draw',
        'existing_loan_payments',
        'net_cash_flow_after_loans',
        'debt_to_income_percent',
        'recommended_emergency_buffer_target',
      ],
    },
    data_completeness: {
      type: Type.STRING,
      description: 'One of: complete, partial, or insufficient.',
    },
    assumptions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Explicit assumptions made or missing sales/expense inputs needed when figures, loan terms, or savings schedules are incomplete.',
    },
    cash_flow_guidance: {
      type: Type.STRING,
      description:
        'Practical budgeting discipline advice covering revenue, inventory turnover, operating costs, and separating household draws.',
    },
    micro_loan_guidance: {
      type: Type.STRING,
      description:
        'Responsible debt-to-income awareness and safe borrowing guidance without credit underwriting or return guarantees.',
    },
    emergency_buffer_plan: {
      type: Type.STRING,
      description:
        'Practical emergency buffer and active savings goal schedule scaled to the user surplus, deficit, or missing transaction inputs.',
    },
    action_steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          priority: {
            type: Type.STRING,
            description: 'High, Medium, or Next',
          },
          action: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: ['priority', 'action', 'rationale'],
      },
      description: '3 to 5 concrete, actionable financial literacy steps.',
    },
    disclaimer: {
      type: Type.STRING,
      description:
        'Clear statement that this guidance is informational budgeting help only, not licensed credit underwriting, and guarantees no returns.',
    },
  },
  required: [
    'out_of_scope',
    'scope_explanation',
    'period_cadence',
    'currency',
    'executive_summary',
    'calculated_metrics',
    'data_completeness',
    'assumptions',
    'cash_flow_guidance',
    'micro_loan_guidance',
    'emergency_buffer_plan',
    'action_steps',
    'disclaimer',
  ],
};

export interface FormattedSavingsGoalDetail {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  remainingAmount: number;
  targetDate?: string;
}

export function formatSavingsGoalsForPrompt(
  savingsGoals: SavingsGoal[] = [],
): FormattedSavingsGoalDetail[] {
  return savingsGoals
    .filter((g) => Boolean(g && typeof g === 'object' && g.name))
    .map((g) => {
      const targetAmount = Math.max(0, round2(Number(g.targetAmount) || 0));
      const currentAmount = Math.max(0, round2(Number(g.currentAmount) || 0));
      const remainingAmount = Math.max(0, round2(targetAmount - currentAmount));
      return {
        id: String(g.id ?? ''),
        name: String(g.name).trim(),
        targetAmount,
        currentAmount,
        remainingAmount,
        ...(typeof g.targetDate === 'string' && g.targetDate.trim()
          ? { targetDate: g.targetDate.trim() }
          : {}),
      };
    });
}

function normalizeCadence(rawCadence: unknown): BudgetCadence {
  if (rawCadence === 'daily' || rawCadence === 'weekly' || rawCadence === 'all_time') {
    return rawCadence;
  }
  return 'all_time';
}

export function sanitizeAnalyzePayload(
  rawBody: unknown,
): Partial<AnalyzeRequestPayload> & AnalyzeRequestPayload {
  const payload =
    rawBody && typeof rawBody === 'object'
      ? (rawBody as Partial<AnalyzeRequestPayload>)
      : {};

  return {
    businessName: String(payload.businessName ?? 'Micro-Enterprise'),
    cadence: normalizeCadence(payload.cadence),
    selectedDate:
      typeof payload.selectedDate === 'string' && payload.selectedDate.trim()
        ? payload.selectedDate.trim()
        : undefined,
    currency: payload.currency ?? 'USD',
    entries: Array.isArray(payload.entries) ? payload.entries : [],
    categories:
      Array.isArray(payload.categories) && payload.categories.length > 0
        ? payload.categories
        : DEFAULT_CATEGORIES,
    dailyNotes:
      payload.dailyNotes && typeof payload.dailyNotes === 'object'
        ? payload.dailyNotes
        : {},
    loans: Array.isArray(payload.loans) ? payload.loans : [],
    savingsGoals: Array.isArray(payload.savingsGoals) ? payload.savingsGoals : [],
    proposedLoan: {
      enabled: hasProposedLoanInput(payload.proposedLoan),
      principalAmount: Math.max(0, Number(payload.proposedLoan?.principalAmount) || 0),
      paymentPerPeriod: Math.max(0, Number(payload.proposedLoan?.paymentPerPeriod) || 0),
      purpose: String(payload.proposedLoan?.purpose ?? ''),
    },
    rawNotes: String(payload.rawNotes ?? ''),
    userQuestion: String(payload.userQuestion ?? ''),
  };
}

export function buildAdvisorPromptText(
  safePayload: AnalyzeRequestPayload,
  todayIso = getTodayIsoDate(),
): string {
  const explicitDate =
    typeof safePayload.selectedDate === 'string' && safePayload.selectedDate.trim()
      ? safePayload.selectedDate.trim()
      : extractExplicitDateFromText(safePayload.userQuestion ?? '', todayIso) ?? undefined;

  const effectiveAnchor =
    explicitDate ?? (safePayload.cadence === 'all_time' ? todayIso : undefined);

  const periodEntries = effectiveAnchor
    ? filterEntriesForPeriod(safePayload.entries, safePayload.cadence, effectiveAnchor)
    : safePayload.entries;

  const periodInfo = effectiveAnchor
    ? getPeriodDateRange(safePayload.cadence, effectiveAnchor)
    : null;

  const summary = calculateLedgerSummary(
    periodEntries,
    safePayload.loans,
    safePayload.proposedLoan,
    safePayload.cadence,
    safePayload.rawNotes,
    safePayload.categories,
  );

  const formattedGoals = formatSavingsGoalsForPrompt(safePayload.savingsGoals ?? []);
  const savingsSummary = getSavingsSummary(safePayload.savingsGoals ?? []);

  const dailyNotesEntries = Object.entries(safePayload.dailyNotes ?? {}).filter(
    ([, note]) => typeof note === 'string' && note.trim().length > 0,
  );

  const hasNoCashFlowData =
    periodEntries.length === 0 ||
    (summary.totalIncome === 0 &&
      summary.inventoryCosts === 0 &&
      summary.operatingExpenses === 0 &&
      summary.householdDraw === 0 &&
      summary.existingLoanPayments === 0 &&
      summary.savingsDepositsFromLedger === 0 &&
      summary.savingsWithdrawalsFromLedger === 0);

  const savingsGuidanceInstruction =
    formattedGoals.length > 0
      ? `\nActive Savings Goals Summary (MUST reference explicitly in your reply):\n${formattedGoals
          .map(
            (g) =>
              `- "${g.name}": saved ${g.currentAmount} ${safePayload.currency} of ${g.targetAmount} ${safePayload.currency} target (${g.remainingAmount} ${safePayload.currency} remaining${g.targetDate ? `, target date ${g.targetDate}` : ''})`,
          )
          .join('\n')}${
          hasNoCashFlowData
            ? `\nNote on Missing Cash Flow: Transaction cash-flow data is currently absent or zero (${summary.netSurplusAfterHouseholdAndLoans.toFixed(2)} remaining). Do NOT ignore the active savings goals—acknowledge each goal's target and remaining balance, and clearly explain what sales and expense entries are needed to calculate a safe savings contribution schedule.`
            : ''
        }`
      : '';

  return `Analyze the following micro-entrepreneur submission. Remember: if the user question or notes are unrelated to personal/micro-business budgeting, cash flow, savings goals, or micro-loan financial literacy, set out_of_scope to true and explain the boundary concisely.

Business Name: ${safePayload.businessName}
Today's Date: ${todayIso}
Cadence: ${safePayload.cadence}${periodInfo ? ` (${periodInfo.label})` : ' (Overall current store totals anchored to today)'}
Currency: ${safePayload.currency}

Transaction Categories (${safePayload.categories?.length ?? 0}):
${JSON.stringify(safePayload.categories, null, 2)}

${effectiveAnchor ? `Filtered Entries (${periodEntries.length} in requested window, ${safePayload.entries.length} total)` : `Current Store Entries (${periodEntries.length} total)`}:
${JSON.stringify(periodEntries, null, 2)}

Existing Loan Obligations (${safePayload.loans.length}):
${JSON.stringify(safePayload.loans, null, 2)}

Savings Goals (${savingsSummary.goalCount} of ${savingsSummary.maxGoals} max — Saved ${savingsSummary.totalSaved} / Target ${savingsSummary.totalTarget}, ${savingsSummary.percentComplete}%):
${JSON.stringify(formattedGoals, null, 2)}${savingsGuidanceInstruction}

Proposed New Micro-Loan Consideration:
${JSON.stringify(safePayload.proposedLoan, null, 2)}

Deterministic Ledger Totals Computed from Structured Entries:
${JSON.stringify(summary, null, 2)}

Daily Notes by Date (${dailyNotesEntries.length}):
${dailyNotesEntries.length > 0 ? dailyNotesEntries.map(([d, n]) => `- ${d}: ${n}`).join('\n') : '(none)'}

Additional Raw Notes from Entrepreneur:
${safePayload.rawNotes || '(none)'}

Entrepreneur Question / Focus:
${safePayload.userQuestion || 'Please evaluate my cash flow, existing loan load, savings goals, emergency buffer, and safe borrowing habits.'}`;
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface AnalyzeHandlerResult {
  status: number;
  body: AdvisorResponse | { error: string };
}

export async function processAnalyzeRequest(
  rawBody: unknown,
): Promise<AnalyzeHandlerResult> {
  const safePayload = sanitizeAnalyzePayload(rawBody);
  const validation = validateAdvisorRequest(safePayload);
  if (!validation.valid) {
    return {
      status: 400,
      body: { error: validation.error ?? 'Invalid analysis request.' },
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: {
        error:
          'GEMINI_API_KEY is not configured in the server environment. Please add your Gemini API key in Settings > Secrets.',
      },
    };
  }

  const promptText = buildAdvisorPromptText(safePayload, getTodayIsoDate());

  const callGeminiWithRetry = async () => {
    const candidateModels = [
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      'gemini-2.5-flash',
    ];
    let lastError: unknown;

    for (const modelName of candidateModels) {
      const maxAttempts = 2;
      let modelNotFound = false;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          return await ai.models.generateContent({
            model: modelName,
            contents: promptText,
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              responseSchema: ADVISOR_RESPONSE_SCHEMA,
            },
          });
        } catch (err: unknown) {
          lastError = err;
          const status =
            typeof (err as { status?: unknown })?.status === 'number'
              ? (err as { status: number }).status
              : 500;
          if (status === 404) {
            modelNotFound = true;
            break;
          }
          const isTransient = status === 503 || status === 500 || status === 502;
          if (!isTransient || attempt === maxAttempts) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
        }
      }

      if (!modelNotFound) {
        break;
      }
    }

    throw lastError;
  };

  try {
    const response = await callGeminiWithRetry();
    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return {
        status: 502,
        body: { error: 'Zard received an empty reply. Please try again.' },
      };
    }

    const parsed = JSON.parse(rawText) as AdvisorResponse;
    return { status: 200, body: parsed };
  } catch (err: unknown) {
    const rawMessage =
      err instanceof Error ? err.message : 'Unexpected error calling Gemini API.';
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const friendly = formatFriendlyAdvisorError(rawMessage, status);
    console.error('[/api/analyze]', status, rawMessage);
    return {
      status: status >= 400 && status < 600 ? status : 500,
      body: { error: friendly },
    };
  }
}

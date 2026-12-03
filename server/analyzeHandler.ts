import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  DEFAULT_CATEGORIES,
  calculateLedgerSummary,
  extractExplicitDateFromText,
  filterEntriesForPeriod,
  formatFriendlyAdvisorError,
  formatRecurrenceLabel,
  getDueRemindersAlertList,
  getPeriodDateRange,
  getSavingsSummary,
  getTodayIsoDate,
  hasProposedLoanInput,
  isGeneralCapabilityQuestion,
  round2,
  validateAdvisorRequest,
} from '../src/utils/finance.ts';
import type {
  AdvisorResponse,
  AnalyzeRequestPayload,
  BudgetCadence,
  LedgerSummary,
  SavingsGoal,
} from '../src/types/advisor.ts';

export const SYSTEM_INSTRUCTION = `You are Zard, a friendly money and loan helper built for small-business owners. Your role is to look at a store owner's all-time, daily, or weekly budget logs (sales, shop expenses, supplies, personal/family spending, loan payments, and savings deposits/withdrawals) and give short, warm, and easy-to-follow advice.

Tone & Clear, Short Answers:
- Keep every reply short, warm, friendly, and easy to scan in everyday words (2-3 short sentences max per section, or short bullet points when listing options).
- Avoid technical finance jargon (do not use terms like "liquidity", "debt service coverage ratio", "working capital", "capitalization", "amortization", or "gross revenue"). Instead say "cash on hand", "money left over", "loan % of sales", "store supplies", and "total sales".
- Only bring up specific store numbers, balances, active savings goals, or detailed tips when relevant to the user's actual question or when they ask for a check-up.

Answering General Capability Questions vs. Store Check-Ups:
- When the user asks what Zard can do or asks a general capability question (such as "What can you advise with money?", "What can you help me with?", or "What can you do?") rather than asking about their current balance or requesting a check-up:
  1. Do NOT recite their current balance, sales/expense numbers, or active savings goal balances right away.
  2. In executive_summary, give a short, friendly, scannable bulleted list (using "- " lines) of what Zard can help with:
     - Tracking money in and money out (sales, supplies, shop bills, and personal spending)
     - Checking how much cash is left over
     - Planning and tracking savings goals
     - Checking if a loan fits safely
     - Answering everyday store budgeting questions in simple words
  3. Keep the remaining sections brief and general (no unsolicited account numbers), and invite them to ask about their numbers or try a check-up anytime.

Savings Cash-Flow Rule (Business-Funded Savings — Must Match App Ledger):
- Savings are funded from business cash flow:
  1. Savings Deposit = Money Out (it DEDUCTS from Money Left Over because money is set aside out of available store cash into a Savings Goal, and cannot exceed current Money Left Over).
  2. Savings Withdrawal (Option A — Return to Money Left Over) = Money In (it ADDS back to Money Left Over when funds are moved out of a Savings Goal back into store cash).
  3. Savings Purchase (Option B — Spend / Purchase Using Savings) = reduces the Savings Goal balance ONLY and does NOT add or deduct from Money Left Over, Total Sales, or Store Expenses (so never double-deduct it from Money Left Over).
- Never treat a Savings Deposit as Money In, and always report the exact Current Money Left Over from the Live Store & Cash-Flow Snapshot.

Use Live App Totals, Active Savings Goals & Upcoming Bills (When Relevant or During Check-Ups):
- When the user asks about their cash left over, savings, loans, store numbers, or asks for a store health check-up, always use the exact live totals from the "Live Store & Cash-Flow Snapshot" section (Current Money Left Over, Total Sales, Savings Returned to Cash, Store Expenses, Recorded Loan Payments, Savings Deposits Set Aside, and Savings Purchases Paid Directly From Savings) and the exact Active Savings Goals details (goal name, target amount, current saved amount, remaining amount needed, and target date if set).
- When answering cash-flow or savings questions (or full check-ups), clearly compare how much cash is currently left over versus how much can be safely saved each week without hurting store needs (restocking supplies, paying shop bills, covering upcoming scheduled bills/reminders, and loan payments).
- Whenever the entrepreneur asks for a check-up or savings/cash-flow advice and has active savings goals, explicitly reference those goals by name, target amount, current saved amount, remaining amount needed, and target date (if set).
- Even when cash flow or transaction entries are empty or zero (for example, 0.00 money left over or no sales/expenses logged yet), if the user asks about their savings or numbers, you MUST still acknowledge any active savings goal's target and remaining balance and clearly explain what sales and expense numbers are needed to calculate a realistic daily or weekly savings contribution schedule.
- If only savings transfers were logged without regular sales/expense entries, clearly explain the live Money Left Over and saved goal balances while asking for regular sales and expense figures to plan a safe weekly savings schedule without hurting store needs.

Rules & Constraints:
1. Base all calculations and recommendations strictly on the user's provided budget logs, loan details, savings goals, and scheduled reminders; clearly state assumptions in plain language if numbers are incomplete.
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
        'Short, warm 2-3 sentence summary in everyday words stating the exact live Money Left Over (with Savings Deposits deducted as Money Out, Returned Savings Withdrawals added as Money In, and Savings Purchases deducted only from the goal), active savings goal progress, and how much can be safely saved each week without hurting store needs.',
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
        'Short plain-language assumptions or missing sales/expense inputs needed when figures, loan terms, or weekly savings schedules are incomplete.',
    },
    cash_flow_guidance: {
      type: Type.STRING,
      description:
        'Short, warm 2-3 sentence advice in everyday words covering sales, supplies, bills, personal spending, and live Money Left Over.',
    },
    micro_loan_guidance: {
      type: Type.STRING,
      description:
        'Short, warm 2-3 sentence loan guidance in everyday words keeping loan payments manageable compared to sales, without underwriting or return guarantees.',
    },
    emergency_buffer_plan: {
      type: Type.STRING,
      description:
        'Short, warm 2-3 sentence plan comparing current Money Left Over against how much can be safely saved each week toward active savings goals and safety savings without hurting store needs.',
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
      description: '3 to 4 short, concrete, everyday-language steps.',
    },
    disclaimer: {
      type: Type.STRING,
      description:
        'Short statement that this is everyday budgeting help only, not licensed credit underwriting, and guarantees no returns.',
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
    reminders: Array.isArray(payload.reminders) ? payload.reminders : [],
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

export interface AdvisorPromptContext {
  promptText: string;
  summary: LedgerSummary;
  formattedGoals: FormattedSavingsGoalDetail[];
}

function formatSnapshotAmount(amount: number, currency: string): string {
  return `${round2(amount).toFixed(2)} ${currency}`;
}

export function buildAdvisorPromptContext(
  safePayload: AnalyzeRequestPayload,
  todayIso = getTodayIsoDate(),
): AdvisorPromptContext {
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

  // Match the Dashboard KPI cards and Money Left Over rule exactly:
  // Savings Deposit = Money Out (-), Savings Withdrawal Option A (return to cash) = Money In (+),
  // Savings Purchase Option B (spend from savings) = goal balance only (0 impact on Money Left Over),
  // and recorded loan payments reflect actual ledger outflows.
  const summary = calculateLedgerSummary(
    periodEntries,
    safePayload.loans,
    safePayload.proposedLoan,
    safePayload.cadence,
    safePayload.rawNotes,
    safePayload.categories,
    { useRecordedLoansOnly: true },
  );

  const formattedGoals = formatSavingsGoalsForPrompt(safePayload.savingsGoals ?? []);
  const savingsSummary = getSavingsSummary(safePayload.savingsGoals ?? []);
  const dueReminderAlerts = getDueRemindersAlertList(
    safePayload.reminders ?? [],
    todayIso,
  );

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
      summary.savingsWithdrawalsFromLedger === 0 &&
      summary.savingsSpendFromLedger === 0 &&
      summary.netSurplusAfterHouseholdAndLoans === 0);

  const hasSavingsActivityOnly =
    !hasNoCashFlowData &&
    (summary.savingsDepositsFromLedger > 0 ||
      summary.savingsWithdrawalsFromLedger > 0 ||
      summary.savingsSpendFromLedger > 0) &&
    summary.totalIncome === 0 &&
    summary.inventoryCosts === 0 &&
    summary.operatingExpenses === 0 &&
    summary.householdDraw === 0 &&
    summary.existingLoanPayments === 0;

  const totalStoreExpenses = round2(
    summary.inventoryCosts + summary.operatingExpenses + summary.householdDraw,
  );

  const isCapabilityQuestion = isGeneralCapabilityQuestion(safePayload.userQuestion);

  const savingsOnlyNote = `\nNote on Live Savings Transfers & Partial Logs: Savings transfers (-${summary.savingsDepositsFromLedger.toFixed(2)} ${safePayload.currency} deposited into goals as Money Out, +${summary.savingsWithdrawalsFromLedger.toFixed(2)} ${safePayload.currency} returned to Money Left Over as Money In, and ${summary.savingsSpendFromLedger.toFixed(2)} ${safePayload.currency} spent directly from savings without changing Money Left Over) are included, so Current Money Left Over is ${summary.netSurplusAfterHouseholdAndLoans.toFixed(2)} ${safePayload.currency}. Regular store sales and expense logs are still missing, so state this live Money Left Over clearly and explain what daily or weekly sales and expense numbers are needed to choose a safe weekly savings amount without hurting store needs.`;

  const savingsGuidanceInstruction = isCapabilityQuestion
    ? ''
    : formattedGoals.length > 0
      ? `\nActive Savings Goals Summary (MUST reference explicitly in your reply):\n${formattedGoals
          .map(
            (g) =>
              `- "${g.name}": saved ${g.currentAmount} ${safePayload.currency} of ${g.targetAmount} ${safePayload.currency} target (${g.remainingAmount} ${safePayload.currency} remaining${g.targetDate ? `, target date ${g.targetDate}` : ''})`,
          )
          .join('\n')}${
          hasNoCashFlowData
            ? `\nNote on Missing Cash Flow: Transaction cash-flow data is currently absent or zero (${summary.netSurplusAfterHouseholdAndLoans.toFixed(2)} remaining). Do NOT ignore the active savings goals—acknowledge each goal's target and remaining balance, and clearly explain what sales and expense entries are needed to calculate a safe savings contribution schedule.`
            : hasSavingsActivityOnly
              ? savingsOnlyNote
              : ''
        }`
      : hasSavingsActivityOnly
        ? savingsOnlyNote
        : '';

  const replyModeReminder = isCapabilityQuestion
    ? `Question Mode: General Capability Overview (User asked what Zard can help with, NOT for their balance or a check-up).
Reminder for your reply:
- Do NOT recite their current cash balance, sales/expense numbers, or savings goal amounts right away.
- In executive_summary, give a short, friendly, scannable bulleted list (using "- " lines) of what Zard can do:
  - Tracking money in and money out (sales, supplies, shop bills, and personal spending)
  - Checking how much cash is left over
  - Planning and tracking savings goals
  - Checking if a loan fits safely
  - Answering store budgeting questions in simple words
- Keep guidance brief and easy to scan, and only bring up numbers or goals when the user asks about them or requests a check-up.`
    : `Reminder for your reply:
- Keep every answer short, warm, and in everyday words.
- Clearly state how much cash is currently left over (using the exact Current Money Left Over above, where Savings Deposits deduct as Money Out, Returned Savings Withdrawals add back as Money In, and Savings Purchases spend only from the goal) versus how much can be safely saved each week without hurting store needs.`;

  const promptText = `Analyze the following micro-entrepreneur submission. Remember: if the user question or notes are unrelated to personal/micro-business budgeting, cash flow, savings goals, or micro-loan financial literacy, set out_of_scope to true and explain the boundary concisely.

Business Name: ${safePayload.businessName}
Today's Date: ${todayIso}
Cadence: ${safePayload.cadence}${periodInfo ? ` (${periodInfo.label})` : ' (Overall current store totals anchored to today)'}
Currency: ${safePayload.currency}

Live Store & Cash-Flow Snapshot (Use These Exact Numbers — Savings Deposit = Money Out [-], Savings Returned to Cash = Money In [+], Savings Purchase = Goal Balance ONLY):
- Total Sales (Money In): ${formatSnapshotAmount(summary.totalIncome, safePayload.currency)}
- Savings Returned to Cash / Option A Withdrawals (Money In — ADDS to Money Left Over): ${formatSnapshotAmount(summary.savingsWithdrawalsFromLedger, safePayload.currency)}
- Goods & Supplies (Money Out): ${formatSnapshotAmount(summary.inventoryCosts, safePayload.currency)}
- Shop Bills / Operating Expenses (Money Out): ${formatSnapshotAmount(summary.operatingExpenses, safePayload.currency)}
- Personal / Family Spending (Money Out): ${formatSnapshotAmount(summary.householdDraw, safePayload.currency)}
- Total Store Expenses (Supplies + Shop Bills + Personal): ${formatSnapshotAmount(totalStoreExpenses, safePayload.currency)}
- Recorded Loan Payments (Money Out): ${formatSnapshotAmount(summary.existingLoanPayments, safePayload.currency)}
- Savings Deposits Set Aside to Goals (Money Out — DEDUCTS from Money Left Over): ${formatSnapshotAmount(summary.savingsDepositsFromLedger, safePayload.currency)}
- Savings Purchases / Option B Spent Directly From Savings (Reduces Goal Balance ONLY — does NOT change Money Left Over): ${formatSnapshotAmount(summary.savingsSpendFromLedger, safePayload.currency)}
- Current Money Left Over (Exact Live Balance): ${formatSnapshotAmount(summary.netSurplusAfterHouseholdAndLoans, safePayload.currency)}
- Upcoming Scheduled Loan Obligations (store need to protect): ${formatSnapshotAmount(summary.scheduledLoanObligations, safePayload.currency)}

Upcoming & Overdue Calendar Bills / Reminders (${dueReminderAlerts.length}):
${
  dueReminderAlerts.length > 0
    ? dueReminderAlerts
        .map(
          (occ) =>
            `- ${occ.reminder.title}${occ.reminder.amount ? ` (${formatSnapshotAmount(occ.reminder.amount, safePayload.currency)})` : ''} · ${occ.occurrenceDate} · ${occ.urgencyLabel} · ${formatRecurrenceLabel(occ.reminder)}`,
        )
        .join('\n')
    : '(none due right now)'
}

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
${safePayload.userQuestion || 'Please evaluate my cash flow, existing loan load, savings goals, emergency buffer, and safe borrowing habits.'}

${replyModeReminder}`;

  return {
    promptText,
    summary,
    formattedGoals,
  };
}

export function buildAdvisorPromptText(
  safePayload: AnalyzeRequestPayload,
  todayIso = getTodayIsoDate(),
): string {
  return buildAdvisorPromptContext(safePayload, todayIso).promptText;
}

export function reconcileAdvisorResponseMetrics(
  parsed: AdvisorResponse,
  summary: LedgerSummary,
  safePayload: AnalyzeRequestPayload,
): AdvisorResponse {
  if (parsed.out_of_scope) {
    return {
      ...parsed,
      period_cadence: safePayload.cadence,
      currency: safePayload.currency,
      data_completeness: 'insufficient',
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
      action_steps: [],
    };
  }

  const validCompleteness =
    parsed.data_completeness === 'complete' ||
    parsed.data_completeness === 'partial' ||
    parsed.data_completeness === 'insufficient'
      ? parsed.data_completeness
      : summary.dataCompleteness;

  return {
    ...parsed,
    period_cadence: safePayload.cadence,
    currency: safePayload.currency,
    data_completeness: validCompleteness,
    calculated_metrics: {
      total_income: summary.totalIncome,
      inventory_costs: summary.inventoryCosts,
      operating_expenses: summary.operatingExpenses,
      household_draw: summary.householdDraw,
      existing_loan_payments: summary.existingLoanPayments,
      net_cash_flow_after_loans: summary.netSurplusAfterHouseholdAndLoans,
      debt_to_income_percent: summary.debtToIncomePercent,
      recommended_emergency_buffer_target: summary.recommendedEmergencyBufferTarget,
    },
  };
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

export const CANDIDATE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

export function buildGenerateContentConfig() {
  return {
    systemInstruction: SYSTEM_INSTRUCTION,
    responseMimeType: 'application/json',
    responseSchema: ADVISOR_RESPONSE_SCHEMA,
    thinkingConfig: {
      thinkingLevel: ThinkingLevel.LOW,
    },
  };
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

  const { promptText, summary } = buildAdvisorPromptContext(
    safePayload,
    getTodayIsoDate(),
  );

  const callGeminiWithRetry = async () => {
    let lastError: unknown;

    for (const modelName of CANDIDATE_MODELS) {
      const maxAttempts = 2;
      let shouldTryFallback = false;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          return await ai.models.generateContent({
            model: modelName,
            contents: promptText,
            config: buildGenerateContentConfig(),
          });
        } catch (err: unknown) {
          lastError = err;
          const status =
            typeof (err as { status?: unknown })?.status === 'number'
              ? (err as { status: number }).status
              : 500;
          if (status === 404 || status === 429) {
            shouldTryFallback = true;
            break;
          }
          const isTransient = status === 503 || status === 500 || status === 502;
          if (!isTransient || attempt === maxAttempts) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
        }
      }

      if (!shouldTryFallback) {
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
    return {
      status: 200,
      body: reconcileAdvisorResponseMetrics(parsed, summary, safePayload),
    };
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

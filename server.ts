import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  validateAdvisorRequest,
} from './src/utils/finance.ts';
import type { AnalyzeRequestPayload, AdvisorResponse } from './src/types/advisor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SYSTEM_INSTRUCTION = `You are Zard, an AI money and loan advisor built for small-business owners. Your role is to analyze a small store owner's daily or weekly budget logs (sales, shop expenses, supplies, personal/family spending, and loan payments) and give practical, warm, and easy-to-follow advice.

Tone & Language:
- Write in short, warm, everyday words that any small shop owner can immediately understand.
- Avoid technical finance jargon (do not use terms like "liquidity", "debt service coverage ratio", "working capital", "capitalization", "amortization", or "gross revenue"). Instead say "cash on hand", "money left over", "loan % of sales", "store supplies", and "total sales".
- Keep each paragraph concise (2-4 short sentences max).

Rules & Constraints:
1. Base all calculations and recommendations strictly on the user's provided budget logs and loan details; clearly state assumptions in plain language if numbers are incomplete.
2. Never guarantee investment returns or act as a licensed credit underwriter; frame advice around simple budgeting habits, keeping loan payments manageable compared to sales, building emergency savings, and safe borrowing.
3. Reject requests unrelated to personal/micro-business budgeting, cash flow, or micro-loan financial literacy by setting out_of_scope: true and explaining the boundary concisely in scope_explanation. When out_of_scope is true, set calculated_metrics numbers to 0, data_completeness to "insufficient", action_steps to an empty array, and provide a clear boundary message.
4. Always output valid JSON matching the configured response schema with no extra markdown or commentary outside the JSON.`;

const ADVISOR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    out_of_scope: {
      type: Type.BOOLEAN,
      description:
        'True if the user request or notes are unrelated to personal/micro-business budgeting, cash flow, or micro-loan financial literacy.',
    },
    scope_explanation: {
      type: Type.STRING,
      description:
        'Concise explanation of the domain boundary if out_of_scope is true; otherwise empty string.',
    },
    period_cadence: {
      type: Type.STRING,
      description: 'daily, weekly, or unspecified based strictly on provided logs.',
    },
    currency: {
      type: Type.STRING,
      description: 'Currency code provided by the user (e.g., PHP, USD, KES, INR, NGN).',
    },
    executive_summary: {
      type: Type.STRING,
      description:
        'Plain-language 2-3 sentence summary of cash-flow health and borrowing readiness.',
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
        'Explicit assumptions made when figures, loan terms, or cost categories are incomplete.',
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
        'Practical emergency buffer habit scaled to the user surplus or deficit.',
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

function getGeminiClient(): GoogleGenAI | null {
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze', async (req, res) => {
    const payload = (req.body ?? {}) as Partial<AnalyzeRequestPayload>;
    const validation = validateAdvisorRequest(payload);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in the server environment. Please add your Gemini API key in Settings > Secrets.',
      });
      return;
    }

    const safePayload: AnalyzeRequestPayload = {
      businessName: String(payload.businessName ?? 'Micro-Enterprise'),
      cadence: payload.cadence === 'daily' ? 'daily' : 'weekly',
      selectedDate:
        typeof payload.selectedDate === 'string' ? payload.selectedDate : undefined,
      currency: payload.currency ?? 'USD',
      entries: Array.isArray(payload.entries) ? payload.entries : [],
      categories: Array.isArray(payload.categories)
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

    const todayIso = getTodayIsoDate();
    const explicitDate =
      typeof payload.selectedDate === 'string' && payload.selectedDate.trim()
        ? payload.selectedDate.trim()
        : extractExplicitDateFromText(safePayload.userQuestion ?? '', todayIso) ?? undefined;

    const periodEntries = explicitDate
      ? filterEntriesForPeriod(
          safePayload.entries,
          safePayload.cadence,
          explicitDate,
        )
      : safePayload.entries;

    const periodInfo = explicitDate
      ? getPeriodDateRange(safePayload.cadence, explicitDate)
      : null;

    const summary = calculateLedgerSummary(
      periodEntries,
      safePayload.loans,
      safePayload.proposedLoan,
      safePayload.cadence,
      safePayload.rawNotes,
      safePayload.categories,
    );

    const savingsSummary = getSavingsSummary(safePayload.savingsGoals ?? []);

    const dailyNotesEntries = Object.entries(safePayload.dailyNotes ?? {}).filter(
      ([, note]) => typeof note === 'string' && note.trim().length > 0,
    );

    const promptText = `Analyze the following micro-entrepreneur submission. Remember: if the user question or notes are unrelated to personal/micro-business budgeting, cash flow, or micro-loan financial literacy, set out_of_scope to true and explain the boundary concisely.

Business Name: ${safePayload.businessName}
Today's Date: ${todayIso}
Cadence: ${safePayload.cadence}${periodInfo ? ` (Focused on ${periodInfo.label} per user question)` : ' (Overall current store totals anchored to today)'}
Currency: ${safePayload.currency}

Transaction Categories (${safePayload.categories?.length ?? 0}):
${JSON.stringify(safePayload.categories, null, 2)}

${explicitDate ? `Filtered Entries (${periodEntries.length} in requested window, ${safePayload.entries.length} total)` : `Current Store Entries (${periodEntries.length} total)`}:
${JSON.stringify(periodEntries, null, 2)}

Existing Loan Obligations (${safePayload.loans.length}):
${JSON.stringify(safePayload.loans, null, 2)}

Savings Goals (${savingsSummary.goalCount} of ${savingsSummary.maxGoals} max — Saved ${savingsSummary.totalSaved} / Target ${savingsSummary.totalTarget}, ${savingsSummary.percentComplete}%):
${JSON.stringify(safePayload.savingsGoals ?? [], null, 2)}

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

    const callGeminiWithRetry = async () => {
      const candidateModels = ['gemini-2.5-flash', 'gemini-3.1-flash-lite'];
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
        res.status(502).json({
          error: 'Zard received an empty reply. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as AdvisorResponse;
      res.json(parsed);
    } catch (err: unknown) {
      const rawMessage =
        err instanceof Error ? err.message : 'Unexpected error calling Gemini API.';
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const friendly = formatFriendlyAdvisorError(rawMessage, status);
      console.error('[/api/analyze]', status, rawMessage);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: friendly,
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('/{*path}', async (req, res, next) => {
      try {
        const template = fs.readFileSync(
          path.resolve(__dirname, 'index.html'),
          'utf-8',
        );
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Zard server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Coins,
  HelpCircle,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type {
  AdvisorResponse,
  BudgetEntry,
  CategoryDefinition,
  CurrencyCode,
  LoanObligation,
  SavingsGoal,
  SavingsWithdrawalDestination,
} from '../types/advisor.ts';
import {
  formatCurrency,
  getTodayIsoDate,
  hasPendingChatTransaction,
  isSavingsCategory,
  parseChatTransaction,
} from '../utils/finance.ts';
import {
  ChatTransactionCard,
  buildChatSavedEntry,
  type ChatTransactionState,
} from './ChatTransactionCard.tsx';
import { ChatFaqPanel } from './ChatFaqPanel.tsx';
import { ZardLogo } from './ZardLogo.tsx';
import { ZardPetAvatar } from './ZardPetAvatar.tsx';

interface ChatLogItem {
  id: string;
  userText: string;
  tx?: ChatTransactionState;
  answer?: AdvisorResponse;
  error?: string;
}

interface AdvisorViewProps {
  userQuestion: string;
  onChangeUserQuestion: (q: string) => void;
  onRunAnalysis: (questionOverride?: string) => Promise<AdvisorResponse | void>;
  isLoading: boolean;
  error: string | null;
  result: AdvisorResponse | null;
  currency: CurrencyCode;
  categories: CategoryDefinition[];
  entries: BudgetEntry[];
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  onAddEntry: (entry: Omit<BudgetEntry, 'id'>) => void;
  zardPoints: number;
  checkInStreak: number;
  checkedInToday: boolean;
  equippedAccessoryId: string | null;
  equippedBackdropId: string | null;
  onOpenPetProfile: () => void;
}

function resolveDefaultSavingsGoalId(
  cat: CategoryDefinition | null,
  rawText: string,
  savingsGoals: SavingsGoal[],
  categories: CategoryDefinition[],
): string {
  if (!cat || isSavingsCategory(cat.id, categories) === null) return '';
  if (savingsGoals.length === 1) return savingsGoals[0].id;
  const lower = rawText.toLowerCase();
  const matched = savingsGoals.filter((goal) =>
    goal.name
      .toLowerCase()
      .split(/\s+/)
      .some((word) => word.length >= 3 && lower.includes(word)),
  );
  return matched.length === 1 ? matched[0].id : '';
}

export function AdvisorView({
  userQuestion,
  onChangeUserQuestion,
  onRunAnalysis,
  isLoading,
  error,
  result,
  currency,
  categories,
  entries,
  loans,
  savingsGoals,
  onAddEntry,
  zardPoints,
  checkInStreak,
  checkedInToday,
  equippedAccessoryId,
  equippedBackdropId,
  onOpenPetProfile,
}: AdvisorViewProps) {
  const [chatItems, setChatItems] = useState<ChatLogItem[]>([]);
  const [localSending, setLocalSending] = useState(false);
  const [pendingTxNotice, setPendingTxNotice] = useState<string | null>(null);
  const [showFaq, setShowFaq] = useState(false);

  const hasPendingTx = hasPendingChatTransaction(chatItems);

  useEffect(() => {
    if (!hasPendingTx && pendingTxNotice) {
      setPendingTxNotice(null);
    }
  }, [hasPendingTx, pendingTxNotice]);

  const handleSendChat = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading || localSending) return;

    const parsedTx = parseChatTransaction(trimmed, categories, getTodayIsoDate());
    const itemId = `adv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    if (parsedTx) {
      if (hasPendingTx) {
        setPendingTxNotice(
          'Please confirm or cancel the pending transaction below before starting another one.',
        );
        return;
      }
      setPendingTxNotice(null);
      const singleCat =
        parsedTx.matchedCategories.length === 1
          ? parsedTx.matchedCategories[0]
          : null;
      const activeLoans = loans.filter((l) => (Number(l.remainingBalance) || 0) > 0);
      const defaultLoanId =
        singleCat &&
        (singleCat.id === 'loan_payment' || singleCat.costBucket === 'loan_payment') &&
        activeLoans.length === 1
          ? activeLoans[0].id
          : '';
      const defaultGoalId = resolveDefaultSavingsGoalId(
        singleCat,
        trimmed,
        savingsGoals,
        categories,
      );

      setChatItems((prev) => [
        ...prev,
        {
          id: itemId,
          userText: trimmed,
          tx: {
            parsed: parsedTx,
            chosenCategory: singleCat,
            selectedLoanId: defaultLoanId,
            selectedSavingsGoalId: defaultGoalId,
            savingsDestination: parsedTx.suggestedSavingsDestination ?? '',
            status: singleCat ? 'confirming' : 'needs_category',
          },
        },
      ]);
      onChangeUserQuestion('');
      return;
    }

    setChatItems((prev) => [...prev, { id: itemId, userText: trimmed }]);
    onChangeUserQuestion('');
    setLocalSending(true);
    try {
      const response = await onRunAnalysis(trimmed);
      if (response) {
        setChatItems((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, answer: response } : item,
          ),
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Could not reach Zard advisor right now.';
      setChatItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, error: msg } : item)),
      );
    } finally {
      setLocalSending(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!userQuestion.trim()) {
      void onRunAnalysis();
      return;
    }
    void handleSendChat(userQuestion);
  };

  const handleSelectCategory = (itemId: string, cat: CategoryDefinition) => {
    const activeLoans = loans.filter((l) => (Number(l.remainingBalance) || 0) > 0);
    const defaultLoanId =
      (cat.id === 'loan_payment' || cat.costBucket === 'loan_payment') &&
      activeLoans.length === 1
        ? activeLoans[0].id
        : '';
    const targetItem = chatItems.find((item) => item.id === itemId);
    const defaultGoalId = resolveDefaultSavingsGoalId(
      cat,
      targetItem?.userText ?? '',
      savingsGoals,
      categories,
    );
    setChatItems((prev) =>
      prev.map((item) =>
        item.id === itemId && item.tx
          ? {
              ...item,
              tx: {
                ...item.tx,
                chosenCategory: cat,
                selectedLoanId: defaultLoanId,
                selectedSavingsGoalId: defaultGoalId,
                savingsDestination: item.tx.parsed.suggestedSavingsDestination ?? '',
                status: 'confirming',
              },
            }
          : item,
      ),
    );
  };

  const handleChangeLoanId = (itemId: string, loanId: string) => {
    setChatItems((prev) =>
      prev.map((item) =>
        item.id === itemId && item.tx
          ? { ...item, tx: { ...item.tx, selectedLoanId: loanId } }
          : item,
      ),
    );
  };

  const handleChangeSavingsGoalId = (itemId: string, goalId: string) => {
    setChatItems((prev) =>
      prev.map((item) =>
        item.id === itemId && item.tx
          ? { ...item, tx: { ...item.tx, selectedSavingsGoalId: goalId } }
          : item,
      ),
    );
  };

  const handleChangeSavingsDestination = (
    itemId: string,
    destination: SavingsWithdrawalDestination,
  ) => {
    setChatItems((prev) =>
      prev.map((item) =>
        item.id === itemId && item.tx
          ? { ...item, tx: { ...item.tx, savingsDestination: destination } }
          : item,
      ),
    );
  };

  const handleConfirmTx = (itemId: string) => {
    const target = chatItems.find((i) => i.id === itemId);
    if (!target?.tx) return;
    const built = buildChatSavedEntry(
      target.tx,
      loans,
      savingsGoals,
      currency,
      categories,
      entries,
    );
    if (!built) return;
    onAddEntry(built.entry);
    setChatItems((prev) =>
      prev.map((item) =>
        item.id === itemId && item.tx
          ? {
              ...item,
              tx: {
                ...item.tx,
                status: 'saved',
                savedMessage: built.confirmationText,
              },
            }
          : item,
      ),
    );
  };

  const handleCancelTx = (itemId: string) => {
    setChatItems((prev) =>
      prev.map((item) =>
        item.id === itemId && item.tx
          ? { ...item, tx: { ...item.tx, status: 'cancelled' } }
          : item,
      ),
    );
  };

  const handleSwitchToQuestion = async (itemId: string, text: string) => {
    setChatItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { id: item.id, userText: item.userText } : item,
      ),
    );
    setLocalSending(true);
    try {
      const response = await onRunAnalysis(text);
      if (response) {
        setChatItems((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, answer: response } : item,
          ),
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Could not reach Zard advisor right now.';
      setChatItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, error: msg } : item)),
      );
    } finally {
      setLocalSending(false);
    }
  };

  const busy = isLoading || localSending;

  return (
    <div className="space-y-6">
      {/* Chat & Log Input Card */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ZardLogo className="h-8 w-8 shrink-0" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                Chat with Zard
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ask any store money or loan question, or type a quick entry like &ldquo;1000 sales&rdquo;, &ldquo;500 supplies&rdquo;, or &ldquo;250 gas&rdquo; to log it right away.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenPetProfile}
              data-testid="advisor-pet-badge"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-100 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
            >
              <ZardPetAvatar
                backdropId={equippedBackdropId}
                accessoryId={equippedAccessoryId}
                className="h-5 w-5 shrink-0"
              />
              <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums">
                <Coins className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                {zardPoints} pts
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span
                className={
                  checkedInToday
                    ? 'font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums'
                    : 'text-[11px] font-semibold text-teal-700 dark:text-emerald-400'
                }
              >
                {checkedInToday
                  ? `${checkInStreak}d streak`
                  : 'Daily Check-In'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowFaq((prev) => !prev)}
              aria-expanded={showFaq}
              aria-label="Frequently Asked Questions"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showFaq
                  ? 'border-teal-700/40 bg-teal-50 text-teal-900 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27]'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
              <span>FAQ</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void onRunAnalysis()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
              <span>{busy ? 'Checking...' : 'Check Full Store Health'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-4 space-y-3">
          <label htmlFor="advisor-question" className="sr-only">
            Message Zard or log a transaction
          </label>
          <textarea
            id="advisor-question"
            rows={2}
            value={userQuestion}
            onChange={(e) => onChangeUserQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (userQuestion.trim()) {
                  void handleSendChat(userQuestion);
                }
              }
            }}
            placeholder='Try "1000 sales", "250 gas", or "Can my store handle a new weekly loan?"'
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
          />

          {pendingTxNotice && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-200"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>{pendingTxNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Advice uses your current store totals anchored to today&apos;s date.
            </p>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busy ? 'Sending...' : 'Send to Zard'}</span>
            </button>
          </div>
        </form>
      </section>

      {showFaq && <ChatFaqPanel onClose={() => setShowFaq(false)} />}

      {/* Interactive Chat / Quick Logging Feed */}
      {chatItems.length > 0 && (
        <section
          aria-label="Chat conversation"
          className="rounded-xl border border-slate-200/90 bg-white p-5 space-y-4 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Recent Chat
          </h3>
          <div className="space-y-4">
            {chatItems.map((item) => (
              <div key={item.id} className="space-y-2.5">
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white dark:bg-emerald-600">
                    {item.userText}
                  </div>
                </div>

                {item.tx && (
                  <ChatTransactionCard
                    tx={item.tx}
                    categories={categories}
                    entries={entries}
                    loans={loans}
                    savingsGoals={savingsGoals}
                    currency={currency}
                    onSelectCategory={(cat) => handleSelectCategory(item.id, cat)}
                    onChangeLoanId={(loanId) => handleChangeLoanId(item.id, loanId)}
                    onChangeSavingsGoalId={(goalId) =>
                      handleChangeSavingsGoalId(item.id, goalId)
                    }
                    onChangeSavingsDestination={(dest) =>
                      handleChangeSavingsDestination(item.id, dest)
                    }
                    onConfirm={() => handleConfirmTx(item.id)}
                    onCancel={() => handleCancelTx(item.id)}
                    onAskAsQuestion={() =>
                      void handleSwitchToQuestion(item.id, item.userText)
                    }
                  />
                )}

                {!item.tx && !item.answer && !item.error && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-400">
                    Checking your store numbers...
                  </div>
                )}

                {item.error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300"
                  >
                    {item.error}
                  </div>
                )}

                {item.answer && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-700 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-300">
                    {item.answer.out_of_scope ? (
                      <p className="text-red-700 dark:text-red-400">
                        {item.answer.scope_explanation}
                      </p>
                    ) : (
                      <p className="leading-relaxed whitespace-pre-line">{item.answer.executive_summary}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Error State */}
      {error && (
        <section
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/45 dark:text-red-200"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" />
              <div>
                <p className="font-semibold">Could not finish checking your numbers</p>
                <p className="mt-0.5 text-xs leading-relaxed text-red-700 dark:text-red-300">
                  {error}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void onRunAnalysis()}
              disabled={busy}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-50 dark:border-red-800 dark:bg-[#111a18] dark:text-red-200 transition-colors whitespace-nowrap shrink-0"
            >
              Try Again
            </button>
          </div>
        </section>
      )}

      {/* Loading State */}
      {busy && !chatItems.some((c) => !c.tx && !c.answer && !c.error) && (
        <section
          aria-label="Preparing your store money advice"
          className="rounded-xl border border-slate-200/90 bg-white p-6 space-y-5 dark:border-[#1f302b] dark:bg-[#111a18]"
        >
          <div className="h-5 w-48 animate-pulse rounded bg-slate-200 dark:bg-[#1f302b]" />
          <div className="space-y-2">
            <div className="h-3.5 w-full animate-pulse rounded bg-slate-100 dark:bg-[#192824]" />
            <div className="h-3.5 w-5/6 animate-pulse rounded bg-slate-100 dark:bg-[#192824]" />
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 pt-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-lg border border-slate-100 bg-slate-50 dark:border-[#1f302b] dark:bg-[#0d1412]"
              />
            ))}
          </div>
        </section>
      )}

      {/* Empty State */}
      {!busy && !result && !error && chatItems.length === 0 && (
        <section className="rounded-xl border border-slate-200/90 bg-white px-6 py-10 text-center dark:border-[#1f302b] dark:bg-[#111a18]">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Ready to review your store&apos;s numbers or log entries
          </p>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Ask a money question above, click &ldquo;Check Full Store Health&rdquo;, or type something like &ldquo;1000 sales&rdquo; to log a transaction right from chat.
          </p>
        </section>
      )}

      {/* Full Plain Advice Result Card */}
      {!busy && result && (
        <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-[#1f302b]">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {result.out_of_scope ? 'Outside Advisor Scope' : 'Zard Store Advice'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">
                {result.period_cadence === 'all_time'
                  ? 'All-time'
                  : result.period_cadence}{' '}
                tracking
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">
                Numbers: {result.data_completeness}
              </span>
            </div>
          </div>

          {result.out_of_scope ? (
            <div data-testid="out-of-scope-notice" className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    I Can Only Help With Store &amp; Personal Money Questions
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {result.scope_explanation || result.executive_summary}
                  </p>
                </div>
              </div>
              <div className="border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-[#1f302b] dark:text-slate-400">
                <span>
                  Try asking about your daily/weekly store sales, shop bills, savings, or whether a loan fits safely—or type a transaction like &ldquo;500 supplies&rdquo;.
                </span>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#1f302b]">
              {/* Quick Summary */}
              <div className="p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Quick Summary
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {result.executive_summary}
                </p>
              </div>

              {/* Plain-Language Numbers */}
              <div className="p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 mb-3">
                  Your Numbers ({result.currency || currency})
                </h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Total Sales</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(result.calculated_metrics.total_income, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Goods &amp; Supplies</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(result.calculated_metrics.inventory_costs, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Shop Bills</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(result.calculated_metrics.operating_expenses, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Personal/Family Spending</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(result.calculated_metrics.household_draw, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Loan Payments</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(result.calculated_metrics.existing_loan_payments, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Money Left Over</p>
                    <p
                      className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                        result.calculated_metrics.net_cash_flow_after_loans < 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatCurrency(result.calculated_metrics.net_cash_flow_after_loans, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Loan % of Sales</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {result.calculated_metrics.debt_to_income_percent}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Safety Savings Goal</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-teal-800 dark:text-emerald-400 tabular-nums">
                      {formatCurrency(
                        result.calculated_metrics.recommended_emergency_buffer_target,
                        currency,
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Assumptions */}
              {result.assumptions.length > 0 && (
                <div className="p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    What We Assumed or Still Need
                  </h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-slate-700 dark:text-slate-300">
                    {result.assumptions.map((assumption, index) => (
                      <li key={index}>{assumption}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Guidance Pillars */}
              <div className="grid grid-cols-1 divide-y divide-slate-200 dark:divide-[#1f302b] lg:grid-cols-3 lg:divide-y-0 lg:divide-x">
                <div className="p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    Managing Daily Cash
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {result.cash_flow_guidance}
                  </p>
                </div>

                <div className="p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    Safe Borrowing Advice
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {result.micro_loan_guidance}
                  </p>
                </div>

                <div className="p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    Building Safety Savings
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {result.emergency_buffer_plan}
                  </p>
                </div>
              </div>

              {/* Action Steps Table */}
              {result.action_steps.length > 0 && (
                <div className="p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 mb-3">
                    Next Steps to Try
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-[#1f302b] dark:text-slate-400">
                          <th className="py-2 pr-4">Priority</th>
                          <th className="py-2 px-4">What to Do</th>
                          <th className="py-2 pl-4">Why It Helps</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#1a2824]">
                        {result.action_steps.map((step, index) => (
                          <tr key={index}>
                            <td className="py-2.5 pr-4 text-xs font-semibold text-teal-800 dark:text-emerald-400 whitespace-nowrap align-top">
                              {step.priority}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 align-top">
                              {step.action}
                            </td>
                            <td className="py-2.5 pl-4 text-slate-600 dark:text-slate-300 align-top">
                              {step.rationale}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Disclaimer */}
              <div className="bg-slate-50/70 px-5 py-4 text-xs leading-relaxed text-slate-600 dark:bg-[#0d1412] dark:text-slate-400">
                {result.disclaimer}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

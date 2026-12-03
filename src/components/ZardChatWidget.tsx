import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowUpRight, HelpCircle, Send, X } from 'lucide-react';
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
  isGeneralCapabilityQuestion,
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

interface ChatTurn {
  id: string;
  question: string;
  tx?: ChatTransactionState;
  answer?: AdvisorResponse;
  error?: string;
}

interface ZardChatWidgetProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  onAskAdvisor: (question: string) => Promise<AdvisorResponse>;
  onOpenFullAdvice: () => void;
  currency: CurrencyCode;
  categories: CategoryDefinition[];
  entries: BudgetEntry[];
  loans: LoanObligation[];
  savingsGoals: SavingsGoal[];
  onAddEntry: (entry: Omit<BudgetEntry, 'id'>) => void;
  showPetOnChatBubble?: boolean;
  equippedAccessoryId?: string | null;
  equippedBackdropId?: string | null;
}

const QUICK_PROMPTS = [
  'Can I afford a new loan right now?',
  'How much should I save each week?',
  '1000 sales',
];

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

export function ZardChatWidget({
  isOpen,
  onToggleOpen,
  onAskAdvisor,
  onOpenFullAdvice,
  currency,
  categories,
  entries,
  loans,
  savingsGoals,
  onAddEntry,
  showPetOnChatBubble = false,
  equippedAccessoryId = null,
  equippedBackdropId = null,
}: ZardChatWidgetProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [pendingTxNotice, setPendingTxNotice] = useState<string | null>(null);
  const [showFaq, setShowFaq] = useState(false);

  const hasPendingTx = hasPendingChatTransaction(turns);

  useEffect(() => {
    if (!hasPendingTx && pendingTxNotice) {
      setPendingTxNotice(null);
    }
  }, [hasPendingTx, pendingTxNotice]);

  const submitMessage = async (messageText: string) => {
    const trimmed = messageText.trim();
    if (!trimmed || isSending) return;
    setShowFaq(false);

    const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const parsedTx = parseChatTransaction(trimmed, categories, getTodayIsoDate());

    if (parsedTx) {
      if (hasPendingTx) {
        setPendingTxNotice(
          'Please confirm or cancel the pending transaction above before starting another one.',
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

      setTurns((prev) => [
        ...prev,
        {
          id: turnId,
          question: trimmed,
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
      setInput('');
      return;
    }

    setTurns((prev) => [...prev, { id: turnId, question: trimmed }]);
    setInput('');
    setIsSending(true);

    try {
      const response = await onAskAdvisor(trimmed);
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, answer: response } : t)),
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not reach Zard advisor right now.';
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, error: message } : t)),
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleSelectCategory = (turnId: string, cat: CategoryDefinition) => {
    const activeLoans = loans.filter((l) => (Number(l.remainingBalance) || 0) > 0);
    const defaultLoanId =
      (cat.id === 'loan_payment' || cat.costBucket === 'loan_payment') &&
      activeLoans.length === 1
        ? activeLoans[0].id
        : '';
    const targetTurn = turns.find((t) => t.id === turnId);
    const defaultGoalId = resolveDefaultSavingsGoalId(
      cat,
      targetTurn?.question ?? '',
      savingsGoals,
      categories,
    );
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId && t.tx
          ? {
              ...t,
              tx: {
                ...t.tx,
                chosenCategory: cat,
                selectedLoanId: defaultLoanId,
                selectedSavingsGoalId: defaultGoalId,
                savingsDestination: t.tx.parsed.suggestedSavingsDestination ?? '',
                status: 'confirming',
              },
            }
          : t,
      ),
    );
  };

  const handleChangeLoanId = (turnId: string, loanId: string) => {
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId && t.tx
          ? { ...t, tx: { ...t.tx, selectedLoanId: loanId } }
          : t,
      ),
    );
  };

  const handleChangeSavingsGoalId = (turnId: string, goalId: string) => {
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId && t.tx
          ? { ...t, tx: { ...t.tx, selectedSavingsGoalId: goalId } }
          : t,
      ),
    );
  };

  const handleChangeSavingsDestination = (
    turnId: string,
    destination: SavingsWithdrawalDestination,
  ) => {
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId && t.tx
          ? { ...t, tx: { ...t.tx, savingsDestination: destination } }
          : t,
      ),
    );
  };

  const handleConfirmTx = (turnId: string) => {
    const target = turns.find((t) => t.id === turnId);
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
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId && t.tx
          ? {
              ...t,
              tx: {
                ...t.tx,
                status: 'saved',
                savedMessage: built.confirmationText,
              },
            }
          : t,
      ),
    );
  };

  const handleCancelTx = (turnId: string) => {
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId && t.tx
          ? { ...t, tx: { ...t.tx, status: 'cancelled' } }
          : t,
      ),
    );
  };

  const handleSwitchToQuestion = async (turnId: string, text: string) => {
    setTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { id: t.id, question: t.question } : t)),
    );
    setIsSending(true);
    try {
      const response = await onAskAdvisor(text);
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, answer: response } : t)),
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not reach Zard advisor right now.';
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, error: message } : t)),
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage(input);
  };

  return (
    <div className="fixed bottom-20 right-4 z-40 lg:bottom-6 lg:right-6">
      {isOpen && (
        <section
          role="dialog"
          aria-label="Chat with Zard"
          className="mb-3 flex w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1f302b] dark:bg-[#111a18]"
        >
          {/* Chat Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-[#1f302b] dark:bg-[#0d1412]">
            <div className="flex items-center gap-2.5 min-w-0">
              {showPetOnChatBubble ? (
                <ZardPetAvatar
                  backdropId={equippedBackdropId}
                  accessoryId={equippedAccessoryId}
                  className="h-8 w-8 shrink-0"
                />
              ) : (
                <ZardLogo className="h-8 w-8 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-50 leading-tight">
                  Chat with Zard
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Ask money questions or log transactions
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowFaq((prev) => !prev)}
                aria-expanded={showFaq}
                title="Frequently Asked Questions"
                aria-label="Frequently Asked Questions"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showFaq
                    ? 'bg-teal-50 text-teal-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#16221f] dark:hover:text-slate-100'
                }`}
              >
                <HelpCircle className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
                <span>FAQ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenFullAdvice();
                  onToggleOpen(false);
                }}
                title="Open full Chat with Zard page"
                aria-label="Open full Chat with Zard page"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#16221f] dark:hover:text-slate-100 transition-colors"
              >
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onToggleOpen(false)}
                aria-label="Close chat window"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#16221f] dark:hover:text-slate-100 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages Body */}
          <div className="max-h-[360px] min-h-[220px] flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {showFaq ? (
              <ChatFaqPanel compact onClose={() => setShowFaq(false)} />
            ) : turns.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-300">
                  Hi! I&apos;m Zard. Ask me about your store&apos;s cash, loans, or savings—or type something like <strong className="text-slate-900 dark:text-slate-100">&ldquo;1000 sales&rdquo;</strong> or <strong className="text-slate-900 dark:text-slate-100">&ldquo;250 gas&rdquo;</strong> to log it quickly.
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Try one of these
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void submitMessage(prompt)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium text-slate-700 hover:border-teal-700/40 hover:bg-teal-50/40 hover:text-teal-900 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:border-emerald-500/50 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200 transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              turns.map((turn) => (
                <div key={turn.id} className="space-y-2">
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-lg bg-teal-700 px-3 py-2 text-xs text-white dark:bg-emerald-600">
                      {turn.question}
                    </div>
                  </div>

                  {turn.tx && (
                    <ChatTransactionCard
                      tx={turn.tx}
                      categories={categories}
                      entries={entries}
                      loans={loans}
                      savingsGoals={savingsGoals}
                      currency={currency}
                      compact
                      onSelectCategory={(cat) => handleSelectCategory(turn.id, cat)}
                      onChangeLoanId={(loanId) => handleChangeLoanId(turn.id, loanId)}
                      onChangeSavingsGoalId={(goalId) =>
                        handleChangeSavingsGoalId(turn.id, goalId)
                      }
                      onChangeSavingsDestination={(dest) =>
                        handleChangeSavingsDestination(turn.id, dest)
                      }
                      onConfirm={() => handleConfirmTx(turn.id)}
                      onCancel={() => handleCancelTx(turn.id)}
                      onAskAsQuestion={() =>
                        void handleSwitchToQuestion(turn.id, turn.question)
                      }
                    />
                  )}

                  {!turn.tx && !turn.answer && !turn.error && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-400">
                      Checking your store numbers...
                    </div>
                  )}

                  {turn.error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300"
                    >
                      {turn.error}
                    </div>
                  )}

                  {turn.answer && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 space-y-2 dark:border-[#1f302b] dark:bg-[#0d1412] dark:text-slate-300">
                      {turn.answer.out_of_scope ? (
                        <>
                          <p className="font-semibold text-red-700 dark:text-red-400">
                            Outside Store &amp; Money Scope
                          </p>
                          <p>{turn.answer.scope_explanation}</p>
                        </>
                      ) : (
                        <>
                          <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">
                            {turn.answer.executive_summary}
                          </p>
                          {!isGeneralCapabilityQuestion(turn.question) && (
                            <>
                              <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-200 pt-2 font-mono text-[11px] tabular-nums text-slate-600 dark:border-[#1f302b] dark:text-slate-400">
                                <span>
                                  Left over:{' '}
                                  <strong className="text-slate-900 dark:text-slate-100">
                                    {formatCurrency(
                                      turn.answer.calculated_metrics
                                        .net_cash_flow_after_loans,
                                      currency,
                                    )}
                                  </strong>
                                </span>
                                <span>
                                  Loan %:{' '}
                                  <strong className="text-slate-900 dark:text-slate-100">
                                    {
                                      turn.answer.calculated_metrics
                                        .debt_to_income_percent
                                    }
                                    %
                                  </strong>
                                </span>
                              </div>
                              {turn.answer.action_steps.length > 0 && (
                                <p className="border-t border-slate-200 pt-2 text-[11px] text-slate-600 dark:border-[#1f302b] dark:text-slate-400">
                                  <strong className="text-slate-800 dark:text-slate-200">Top tip:</strong>{' '}
                                  {turn.answer.action_steps[0].action}
                                </p>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {pendingTxNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 border-t border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>{pendingTxNotice}</span>
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 dark:border-[#1f302b] dark:bg-[#111a18]"
          >
            <input
              type="text"
              aria-label="Message Zard or log a transaction"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Ask Zard or type "500 supplies"...'
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Send message to Zard"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Lizard Bubble Button */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onToggleOpen(!isOpen)}
          data-testid="floating-chat-bubble-btn"
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Close Chat with Zard' : 'Open Chat with Zard'}
          className={`group flex h-13 w-13 items-center justify-center overflow-hidden rounded-full shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 transition-transform hover:scale-105 ${
            showPetOnChatBubble
              ? 'border border-teal-700/30 bg-transparent dark:border-emerald-400/30'
              : 'border border-teal-800/25 bg-teal-700 text-white hover:bg-teal-800 dark:border-emerald-400/25 dark:bg-emerald-600 dark:hover:bg-emerald-500'
          }`}
        >
          {showPetOnChatBubble ? (
            <ZardPetAvatar
              backdropId={equippedBackdropId}
              accessoryId={equippedAccessoryId}
              roundedFull
              className="h-13 w-13"
            />
          ) : (
            <ZardLogo variant="mark" className="h-9 w-9" />
          )}
        </button>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { ChevronDown, HelpCircle, X } from 'lucide-react';
import { ZARD_FAQ_ITEMS } from '../data/faqItems.ts';

interface ChatFaqPanelProps {
  onClose: () => void;
  compact?: boolean;
}

export function ChatFaqPanel({ onClose, compact = false }: ChatFaqPanelProps) {
  const [openId, setOpenId] = useState<string | null>(ZARD_FAQ_ITEMS[0]?.id ?? null);

  return (
    <div
      role="region"
      aria-label="Frequently Asked Questions"
      data-testid={compact ? 'chat-widget-faq-panel' : 'advisor-faq-panel'}
      className={
        compact
          ? 'flex flex-col space-y-2.5'
          : 'rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#1f302b] dark:bg-[#111a18] dark:shadow-none'
      }
    >
      <div
        className={`flex items-center justify-between gap-2 ${
          compact
            ? 'border-b border-slate-200 pb-2.5 dark:border-[#1f302b]'
            : 'border-b border-slate-200 pb-3 dark:border-[#1f302b]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <HelpCircle className="h-4 w-4 shrink-0 text-teal-700 dark:text-emerald-400" />
          <div className="min-w-0">
            <h3
              className={`font-display font-bold text-slate-900 dark:text-slate-50 ${
                compact ? 'text-xs' : 'text-sm'
              }`}
            >
              Frequently Asked Questions
            </h3>
            {!compact && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Quick guide to logging transactions, loans, savings goals, Zard Pet points, and settings.
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close FAQ"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap shrink-0"
        >
          {compact ? (
            <span>Back to Chat</span>
          ) : (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </>
          )}
        </button>
      </div>

      <div className={compact ? 'space-y-1.5' : 'mt-3 divide-y divide-slate-200 dark:divide-[#1f302b]'}>
        {ZARD_FAQ_ITEMS.map((item) => {
          const isExpanded = openId === item.id;
          return (
            <div
              key={item.id}
              className={
                compact
                  ? 'rounded-lg border border-slate-200 bg-slate-50/70 dark:border-[#1f302b] dark:bg-[#0d1412]'
                  : 'py-2.5 first:pt-0 last:pb-0'
              }
            >
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setOpenId((prev) => (prev === item.id ? null : item.id))}
                className={`flex w-full items-start justify-between gap-2 text-left transition-colors ${
                  compact
                    ? 'px-3 py-2 text-xs font-semibold text-slate-900 hover:text-teal-800 dark:text-slate-100 dark:hover:text-emerald-300'
                    : 'py-1 text-sm font-semibold text-slate-900 hover:text-teal-800 dark:text-slate-100 dark:hover:text-emerald-300'
                }`}
              >
                <span className="min-w-0">
                  <span className="mr-1.5 text-[11px] font-medium text-teal-700 dark:text-emerald-400">
                    {item.topic} ·
                  </span>
                  {item.question}
                </span>
                <ChevronDown
                  className={`mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                    isExpanded ? 'rotate-180 text-teal-700 dark:text-emerald-400' : ''
                  }`}
                />
              </button>
              {isExpanded && (
                <p
                  className={`leading-relaxed text-slate-600 dark:text-slate-300 ${
                    compact ? 'border-t border-slate-200/80 px-3 py-2 text-[11px] dark:border-[#1f302b]' : 'pt-1.5 pb-1 text-xs'
                  }`}
                >
                  {item.answer}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

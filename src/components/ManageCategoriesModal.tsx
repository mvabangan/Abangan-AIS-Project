import { useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, FolderPlus, Plus, Trash2, X } from 'lucide-react';
import type {
  BudgetEntry,
  CategoryDefinition,
  TransactionFlow,
} from '../types/advisor.ts';
import { canDeleteCategory, isSavingsCategory } from '../utils/finance.ts';

interface ManageCategoriesModalProps {
  isOpen: boolean;
  entries: BudgetEntry[];
  categories: CategoryDefinition[];
  onClose: () => void;
  onAddCategory: (label: string, flow: TransactionFlow) => { ok: boolean; error?: string };
  onDeleteCategory: (id: string) => { ok: boolean; error?: string };
}

export function ManageCategoriesModal({
  isOpen,
  entries,
  categories,
  onClose,
  onAddCategory,
  onDeleteCategory,
}: ManageCategoriesModalProps) {
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatFlow, setNewCatFlow] = useState<TransactionFlow>('expense');
  const [flowFilter, setFlowFilter] = useState<'all' | TransactionFlow>('all');
  const [catMessage, setCatMessage] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const regularCategories = categories.filter(
    (cat) => isSavingsCategory(cat.id, categories) === null,
  );
  const visibleCategories =
    flowFilter === 'all'
      ? regularCategories
      : regularCategories.filter((cat) => cat.flow === flowFilter);

  const handleCreateCategory = (e: FormEvent) => {
    e.preventDefault();
    const res = onAddCategory(newCatLabel, newCatFlow);
    if (!res.ok) {
      setCatMessage({
        type: 'error',
        text: res.error ?? 'Could not add category.',
      });
      return;
    }
    setCatMessage({
      type: 'success',
      text: `Added "${newCatLabel.trim()}" under ${newCatFlow === 'income' ? 'Money In (Income)' : 'Money Out (Expense)'}.`,
    });
    setNewCatLabel('');
  };

  const handleRemoveCategory = (catId: string) => {
    const res = onDeleteCategory(catId);
    if (!res.ok) {
      setCatMessage({
        type: 'error',
        text: res.error ?? 'Cannot delete this category.',
      });
      return;
    }
    setCatMessage({
      type: 'success',
      text: 'Unused category removed.',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-categories-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1f302b] dark:bg-[#111a18]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f302b]">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
            <div>
              <h2
                id="manage-categories-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
              >
                Manage Categories
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Category names must be unique across both Money In and Money Out.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manage categories"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#16221f] dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50/70 p-5 dark:border-[#1f302b] dark:bg-[#0d1412]">
          <form
            onSubmit={handleCreateCategory}
            className="grid grid-cols-1 gap-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-5">
              <label
                htmlFor="new-category-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Category Name
              </label>
              <input
                id="new-category-name"
                type="text"
                value={newCatLabel}
                onChange={(e) => {
                  setNewCatLabel(e.target.value);
                  if (catMessage) setCatMessage(null);
                }}
                placeholder="e.g., Online Sales"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="new-category-flow"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Money Flow
              </label>
              <select
                id="new-category-flow"
                value={newCatFlow}
                onChange={(e) => setNewCatFlow(e.target.value as TransactionFlow)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              >
                <option value="income">Money In (Income)</option>
                <option value="expense">Money Out (Expense)</option>
              </select>
            </div>

            <div className="sm:col-span-3 flex items-end">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Category</span>
              </button>
            </div>
          </form>

          {catMessage && (
            <div
              role={catMessage.type === 'error' ? 'alert' : 'status'}
              className={`mt-3 flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                catMessage.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
              }`}
            >
              {catMessage.type === 'error' ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700 dark:text-red-400" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              )}
              <span>{catMessage.text}</span>
            </div>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-2.5 dark:border-[#1f302b] dark:bg-[#111a18]">
          <div
            role="tablist"
            aria-label="Filter categories by money flow"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-[#243833] dark:bg-[#0d1412]"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'income', label: 'Money In' },
                { id: 'expense', label: 'Money Out' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={flowFilter === tab.id}
                onClick={() => setFlowFilter(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  flowFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#15211e] dark:text-slate-50'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {visibleCategories.length} {visibleCategories.length === 1 ? 'category' : 'categories'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#0d1412]">
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-[#1f302b] dark:text-slate-400">
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5 text-right">Entries Using It</th>
                <th className="px-4 py-2.5 text-right">
                  <span className="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1a2824]">
              {visibleCategories.map((cat) => {
                const check = canDeleteCategory(cat.id, entries, categories);
                return (
                  <tr key={cat.id} className="hover:bg-slate-50/80 dark:hover:bg-[#15211e]">
                    <td className="px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {cat.label}
                      {cat.isBuiltIn && (
                        <span className="ml-2 text-[11px] font-normal text-slate-400 dark:text-slate-500">
                          Default
                        </span>
                      )}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap ${
                        cat.flow === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {cat.flow === 'income' ? 'Money In' : 'Money Out'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {check.usageCount}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveCategory(cat.id)}
                        aria-label={`Delete category '${cat.label}'`}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-red-700 dark:text-slate-500 dark:hover:bg-[#1f302b] dark:hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-[#1f302b]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

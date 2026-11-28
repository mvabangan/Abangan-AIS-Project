import { useEffect, useState, type FormEvent } from 'react';
import { Moon, Settings, Sun, Trash2, X } from 'lucide-react';
import type { CurrencyCode } from '../types/advisor.ts';
import type { ThemeMode } from '../App.tsx';

interface SettingsModalProps {
  isOpen: boolean;
  businessName: string;
  currency: CurrencyCode;
  theme: ThemeMode;
  onClose: () => void;
  onSaveSettings: (
    storeName: string,
    currency: CurrencyCode,
    theme: ThemeMode,
  ) => void;
  onResetAccount: () => void;
}

export function SettingsModal({
  isOpen,
  businessName,
  currency,
  theme,
  onClose,
  onSaveSettings,
  onResetAccount,
}: SettingsModalProps) {
  const [draftName, setDraftName] = useState(businessName);
  const [draftCurrency, setDraftCurrency] = useState<CurrencyCode>(currency);
  const [draftTheme, setDraftTheme] = useState<ThemeMode>(theme);
  const [error, setError] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraftName(businessName);
      setDraftCurrency(currency);
      setDraftTheme(theme);
      setError(null);
      setConfirmingReset(false);
    }
  }, [isOpen, businessName, currency, theme]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setError('Please enter your store name.');
      return;
    }
    onSaveSettings(trimmed, draftCurrency, draftTheme);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-settings-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-[#1f302b] dark:bg-[#111a18]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 dark:border-[#1f302b]">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
            <h2
              id="store-settings-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
            >
              Store Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close store settings"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1a2925] dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="settings-store-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Store Name
            </label>
            <input
              id="settings-store-name"
              type="text"
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter your store name"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="settings-currency"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Currency
            </label>
            <select
              id="settings-currency"
              value={draftCurrency}
              onChange={(e) => setDraftCurrency(e.target.value as CurrencyCode)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
            >
              <option value="PHP">PHP (₱)</option>
              <option value="USD">USD ($)</option>
              <option value="KES">KES (KSh)</option>
              <option value="INR">INR (₹)</option>
              <option value="NGN">NGN (₦)</option>
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Appearance
            </span>
            <div
              role="group"
              aria-label="Theme appearance"
              className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-100/80 p-1 dark:border-[#243833] dark:bg-[#0b1110]"
            >
              <button
                type="button"
                onClick={() => setDraftTheme('light')}
                aria-pressed={draftTheme === 'light'}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  draftTheme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-emerald-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setDraftTheme('dark')}
                aria-pressed={draftTheme === 'dark'}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  draftTheme === 'dark'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-emerald-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-[#1f302b]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1b2b27] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
            >
              Save Changes
            </button>
          </div>
        </form>

        {/* Subtle Delete Account / Reset Store Section */}
        <div className="mt-4 border-t border-slate-100 pt-3.5 dark:border-[#1a2824]">
          {!confirmingReset ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Clear all store data and start fresh
              </span>
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete Account</span>
              </button>
            </div>
          ) : (
            <div
              role="region"
              aria-label="Confirm account deletion"
              className="rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs dark:border-red-900/70 dark:bg-red-950/40"
            >
              <p className="font-semibold text-red-900 dark:text-red-200">
                Delete Account &amp; Reset Store?
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-red-800 dark:text-red-300">
                This permanently clears all transactions, loans, savings goals, notes, categories, and your store profile.
              </p>
              <div className="mt-2.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onResetAccount}
                  className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 transition-colors"
                >
                  Confirm Delete Account
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

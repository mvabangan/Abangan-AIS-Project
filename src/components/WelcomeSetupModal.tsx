import { useState, type FormEvent } from 'react';
import { Store } from 'lucide-react';
import type { CurrencyCode } from '../types/advisor.ts';
import { ZardLogo } from './ZardLogo.tsx';

interface WelcomeSetupModalProps {
  initialCurrency?: CurrencyCode;
  onCompleteSetup: (storeName: string, currency: CurrencyCode) => void;
}

export function WelcomeSetupModal({
  initialCurrency = 'PHP',
  onCompleteSetup,
}: WelcomeSetupModalProps) {
  const [storeName, setStoreName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = storeName.trim();
    if (!trimmed) {
      setError('Please enter your store or business name to continue.');
      return;
    }
    setError(null);
    onCompleteSetup(trimmed, currency);
  };

  return (
    <div
      className="flex min-h-screen w-full items-center justify-center bg-gradient-to-br from-slate-50 via-teal-50/50 to-emerald-50/40 p-4 dark:from-[#090d0c] dark:via-[#0d1916] dark:to-[#090d0c]"
      role="main"
      aria-labelledby="welcome-setup-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#1f302b] dark:bg-[#111a18]">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4 dark:border-[#1f302b]">
          <ZardLogo className="h-10 w-10 shrink-0" />
          <div>
            <h1
              id="welcome-setup-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              Welcome to Zard
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set up your store profile to start tracking sales, expenses, and loans.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="welcome-store-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Store or Business Name
            </label>
            <div className="relative">
              <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                id="welcome-store-name"
                type="text"
                autoFocus
                value={storeName}
                onChange={(e) => {
                  setStoreName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g., Maria's Corner Store"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="welcome-currency"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Currency
            </label>
            <select
              id="welcome-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 dark:border-[#243833] dark:bg-[#0b1110] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
            >
              <option value="PHP">PHP (₱)</option>
              <option value="USD">USD ($)</option>
              <option value="KES">KES (KSh)</option>
              <option value="INR">INR (₹)</option>
              <option value="NGN">NGN (₦)</option>
            </select>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              Save &amp; Start
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

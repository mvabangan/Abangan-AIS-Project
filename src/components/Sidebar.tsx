import {
  Landmark,
  LayoutDashboard,
  PiggyBank,
  PlusCircle,
  Settings,
} from 'lucide-react';
import { ZardLogo } from './ZardLogo.tsx';
import { ZardPetAvatar } from './ZardPetAvatar.tsx';

export type WorkspaceTab = 'dashboard' | 'add_entry' | 'loans' | 'savings' | 'advisor';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenSettings: () => void;
  entryCount: number;
  loanCount: number;
  savingsCount: number;
  showPetOnBrandLogo?: boolean;
  equippedAccessoryId?: string | null;
  equippedBackdropId?: string | null;
}

const DESKTOP_NAV_ITEMS: Array<{
  id: Exclude<WorkspaceTab, 'advisor'>;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    mobileLabel: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'add_entry',
    label: 'Record Transaction',
    mobileLabel: 'Record',
    icon: PlusCircle,
  },
  {
    id: 'loans',
    label: 'My Loans',
    mobileLabel: 'Loans',
    icon: Landmark,
  },
  {
    id: 'savings',
    label: 'Savings',
    mobileLabel: 'Savings',
    icon: PiggyBank,
  },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  onOpenSettings,
  entryCount,
  loanCount,
  savingsCount,
  showPetOnBrandLogo = false,
  equippedAccessoryId = null,
  equippedBackdropId = null,
}: SidebarProps) {
  const getCountText = (id: Exclude<WorkspaceTab, 'advisor'>): string | null => {
    if (id === 'dashboard') return String(entryCount);
    if (id === 'loans') return String(loanCount);
    if (id === 'savings') return String(savingsCount);
    return null;
  };

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block lg:w-[260px] lg:shrink-0">
        <div className="sticky top-0 h-screen">
          <div className="flex h-full flex-col justify-between border-r border-slate-200/90 bg-white px-4 py-5 dark:border-[#1c2b27] dark:bg-[#0c1311]">
            <div>
              <div className="flex items-center gap-2.5 border-b border-slate-200/80 px-2 pb-5 dark:border-[#1c2b27]">
                {showPetOnBrandLogo ? (
                  <ZardPetAvatar
                    backdropId={equippedBackdropId}
                    accessoryId={equippedAccessoryId}
                    className="h-8 w-8 shrink-0"
                  />
                ) : (
                  <ZardLogo className="h-8 w-8 shrink-0" />
                )}
                <div className="min-w-0">
                  <span className="block font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-none whitespace-nowrap">
                    Zard
                  </span>
                  <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                    Adapt, save, and grow step by step
                  </span>
                </div>
              </div>

              <nav aria-label="Primary workspace navigation" className="mt-5 space-y-1">
                {DESKTOP_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const countText = getCountText(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTab(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'border border-teal-200/80 bg-teal-50/90 text-teal-900 dark:border-emerald-800/70 dark:bg-emerald-950/75 dark:text-emerald-200'
                          : 'border border-transparent text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#14201d] dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive
                              ? 'text-teal-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                      {countText !== null && (
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            isActive
                              ? 'font-semibold text-teal-700 dark:text-emerald-300'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {countText}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-3 border-t border-slate-200/80 pt-4 px-2 dark:border-[#1c2b27]">
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#14201d] dark:hover:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Settings className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0" />
                <span>Store Settings</span>
              </button>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Smart budgeting &amp; loan planner for small businesses.
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md lg:hidden dark:border-[#1c2b27] dark:bg-[#0c1311]/95"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] sm:text-[11px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-teal-700 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] sm:text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors whitespace-nowrap"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Settings</span>
          </button>
        </div>
      </nav>
    </>
  );
}

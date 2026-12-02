import { useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  ListOrdered,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { NavSection } from '../types/banking';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  clearingCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onResetSandbox: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'wire', label: 'Wire Transfers', icon: ArrowLeftRight },
  { id: 'accounts', label: 'Accounts & FX', icon: Building2 },
  { id: 'ledger', label: 'Ledger', icon: ListOrdered },
  { id: 'beneficiaries', label: 'Beneficiaries', icon: Users },
  { id: 'cards', label: 'Virtual Cards', icon: CreditCard },
  { id: 'developer', label: 'API & Withdrawals', icon: KeyRound },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  clearingCount,
  mobileOpen,
  onCloseMobile,
  onResetSandbox,
}: SidebarProps) {
  const [avatarError, setAvatarError] = useState(false);

  const handleNav = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-[#0E131D] border-r border-slate-200 dark:border-slate-800/90 w-64">
      <div>
        <div className="flex items-center justify-between px-6 h-16 border-b border-slate-200 dark:border-slate-800/90">
          <button
            type="button"
            onClick={() => handleNav('overview')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0 text-emerald-600 dark:text-emerald-400"
            >
              <rect x="2.5" y="2.5" width="19" height="19" rx="4" stroke="currentColor" strokeWidth="2" />
              <path d="M7.5 14.5L11 11L13.5 13.5L16.5 9.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              SQR400
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  isActive
                    ? 'bg-slate-100 text-slate-950 dark:bg-slate-800/80 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800/40'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.id === 'ledger' && clearingCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-amber-600 dark:text-amber-400">
                    {clearingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800/90 space-y-3">
        <div className="flex items-center gap-3 px-2">
          {!avatarError ? (
            <img
              src="/src/assets/images/avatar_treasury_director_1795822625494.jpg"
              alt="Elena Vance, Treasury Director"
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
              EV
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              Elena Vance
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Sandbox Treasury Desk
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetSandbox}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Sandbox Data</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}

import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ArrowRight, Plus } from 'lucide-react';
import { CASHFLOW_SERIES } from '../data/initialBankingData';
import { BankAccount, NavSection, Transaction } from '../types/banking';
import {
  formatCurrency,
  formatShortDateTime,
  formatUsdEquivalent,
} from '../utils/formatters';
import { StatusLabel } from './StatusLabel';

interface OverviewViewProps {
  accounts: BankAccount[];
  transactions: Transaction[];
  onNavigate: (section: NavSection) => void;
  onSelectTransaction: (tx: Transaction) => void;
  onOpenDeposit: (accountId?: string) => void;
}

export function OverviewView({
  accounts,
  transactions,
  onNavigate,
  onSelectTransaction,
  onOpenDeposit,
}: OverviewViewProps) {
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  const totalUsdLiquidity = accounts.reduce(
    (sum, acc) => sum + formatUsdEquivalent(acc.balance, acc.currency),
    0
  );

  const settledCreditsUsd = transactions
    .filter((tx) => tx.direction === 'Credit' && tx.status === 'Settled')
    .reduce((sum, tx) => sum + formatUsdEquivalent(tx.amount, tx.currency), 0);

  const clearingVolumeUsd = transactions
    .filter((tx) => tx.status === 'Clearing')
    .reduce((sum, tx) => sum + formatUsdEquivalent(tx.amount, tx.currency), 0);

  const clearingCount = transactions.filter((tx) => tx.status === 'Clearing').length;

  const maxBar = Math.max(...CASHFLOW_SERIES.flatMap((d) => [d.inflow, d.outflow]), 1);

  return (
    <div className="space-y-8">
      {/* Top Consolidated Liquidity Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Consolidated Liquidity (USD Equivalent) · Sandbox Treasury
              </p>
              <p className="font-mono text-3xl sm:text-4xl font-semibold tabular-nums text-slate-900 dark:text-white mt-2">
                {formatCurrency(totalUsdLiquidity, 'USD')}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenDeposit()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Sandbox Funds</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wire')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <span>Initiate Wire</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Active Currency Accounts</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {accounts.length} Currencies
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Settled Inflows (USD Eq.)</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                +{formatCurrency(settledCreditsUsd, 'USD')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Pending Clearing ({clearingCount})</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {formatCurrency(clearingVolumeUsd, 'USD')}
              </p>
            </div>
          </div>
        </div>

        {/* 7-Day Cashflow Chart */}
        <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                7-Day Wire Volume
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inflow vs. Outflow (USD)
              </p>
            </div>
            {hoveredDayIndex !== null ? (
              <div className="text-right font-mono text-[11px] tabular-nums">
                <p className="text-emerald-600 dark:text-emerald-400">
                  +{formatCurrency(CASHFLOW_SERIES[hoveredDayIndex].inflow, 'USD')}
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  -{formatCurrency(CASHFLOW_SERIES[hoveredDayIndex].outflow, 'USD')}
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-emerald-500 inline-block" aria-hidden="true" />
                  Inflow
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-slate-400 dark:bg-slate-600 inline-block" aria-hidden="true" />
                  Outflow
                </span>
              </div>
            )}
          </div>

          <div className="mt-5 h-32 flex items-end justify-between gap-2">
            {CASHFLOW_SERIES.map((item, idx) => {
              const inflowPct = Math.max(8, Math.round((item.inflow / maxBar) * 100));
              const outflowPct = Math.max(8, Math.round((item.outflow / maxBar) * 100));
              return (
                <div
                  key={item.day}
                  onMouseEnter={() => setHoveredDayIndex(idx)}
                  onMouseLeave={() => setHoveredDayIndex(null)}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end cursor-default"
                >
                  <div className="w-full flex items-end justify-center gap-1 h-24">
                    <div
                      style={{ height: `${inflowPct}%` }}
                      className="w-2.5 rounded-t-sm bg-emerald-500/85 hover:bg-emerald-500 transition-colors"
                      title={`${item.day} Inflow: ${formatCurrency(item.inflow, 'USD')}`}
                    />
                    <div
                      style={{ height: `${outflowPct}%` }}
                      className="w-2.5 rounded-t-sm bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600 transition-colors"
                      title={`${item.day} Outflow: ${formatCurrency(item.outflow, 'USD')}`}
                    />
                  </div>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {item.day.replace('Nov ', '11/')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Multi-Currency Accounts Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Currency Accounts
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('accounts')}
            className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
          >
            Manage Accounts &amp; FX
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {acc.currency} · {acc.bankLocation}
                  </p>
                  <h3 className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                    {acc.name}
                  </h3>
                </div>
                <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                  {acc.bic}
                </span>
              </div>

              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(acc.balance, acc.currency)}
                </p>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {acc.ibanOrAccount}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Ledger Activity */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Ledger Activity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select any entry to inspect wire routing details and MT103 payload.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
          >
            View Full Ledger
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6">Counterparty</th>
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Rail</th>
                <th className="py-3 px-4">Executed</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
              {transactions.slice(0, 6).map((tx) => {
                const isCredit = tx.direction === 'Credit';
                return (
                  <tr
                    key={tx.id}
                    onClick={() => onSelectTransaction(tx)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-6">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          {isCredit ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {tx.counterpartyName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {tx.counterpartyBank}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {tx.reference}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {tx.rail}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatShortDateTime(tx.timestamp)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={tx.status} />
                    </td>
                    <td
                      className={`py-3 px-6 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
                        isCredit
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {isCredit ? '+' : '-'}
                      {formatCurrency(tx.amount, tx.currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

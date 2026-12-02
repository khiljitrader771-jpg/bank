import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Download, Search } from 'lucide-react';
import { CurrencyCode, Transaction, TransactionStatus } from '../types/banking';
import {
  exportTransactionsCsv,
  formatCurrency,
  formatShortDateTime,
} from '../utils/formatters';
import { StatusLabel } from './StatusLabel';

interface LedgerViewProps {
  transactions: Transaction[];
  onSelectTransaction: (tx: Transaction) => void;
  onSettle: (txId: string) => void;
  onReverse: (txId: string) => void;
}

const STATUS_FILTERS: ('All' | TransactionStatus)[] = ['All', 'Settled', 'Clearing', 'Reversed'];
const CURRENCY_FILTERS: ('All' | CurrencyCode)[] = ['All', 'USD', 'EUR', 'GBP', 'CHF'];

export function LedgerView({
  transactions,
  onSelectTransaction,
  onSettle,
  onReverse,
}: LedgerViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | TransactionStatus>('All');
  const [currencyFilter, setCurrencyFilter] = useState<'All' | CurrencyCode>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== 'All' && tx.status !== statusFilter) return false;
      if (currencyFilter !== 'All' && tx.currency !== currencyFilter) return false;
      if (!q) return true;
      return (
        tx.reference.toLowerCase().includes(q) ||
        tx.counterpartyName.toLowerCase().includes(q) ||
        tx.counterpartyBic.toLowerCase().includes(q) ||
        tx.counterpartyIban.toLowerCase().includes(q) ||
        tx.uetr.toLowerCase().includes(q) ||
        tx.remittanceInfo.toLowerCase().includes(q)
      );
    });
  }, [transactions, query, statusFilter, currencyFilter]);

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reference, beneficiary, BIC, or UETR..."
              aria-label="Search ledger transactions"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by currency"
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value as 'All' | CurrencyCode)}
            className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            {CURRENCY_FILTERS.map((cur) => (
              <option key={cur} value={cur}>
                {cur === 'All' ? 'All Currencies' : cur}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => exportTransactionsCsv(filtered)}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No matching ledger records
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clear your active search query or adjust status and currency filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('All');
              setCurrencyFilter('All');
            }}
            className="px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6">Counterparty</th>
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Rail</th>
                <th className="py-3 px-4">Value Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-6 text-right">Lifecycle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
              {filtered.map((tx) => {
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
                            {tx.counterpartyBank} · {tx.counterpartyBic}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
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
                      className={`py-3 px-4 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
                        isCredit
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {isCredit ? '+' : '-'}
                      {formatCurrency(tx.amount, tx.currency)}
                    </td>
                    <td
                      className="py-3 px-6 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {tx.status === 'Clearing' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSettle(tx.id)}
                            className="px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-md transition-colors"
                          >
                            Settle
                          </button>
                          <button
                            type="button"
                            onClick={() => onReverse(tx.id)}
                            className="px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md transition-colors"
                          >
                            Reverse
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectTransaction(tx)}
                          className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                        >
                          Inspect
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

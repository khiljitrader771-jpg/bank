import { FormEvent, useState } from 'react';
import { X } from 'lucide-react';
import { BankAccount } from '../types/banking';
import { formatCurrency } from '../utils/formatters';

interface DepositModalProps {
  accounts: BankAccount[];
  initialAccountId?: string;
  onClose: () => void;
  onDeposit: (accountId: string, amount: number, memo: string) => void;
}

export function DepositModal({ accounts, initialAccountId, onClose, onDeposit }: DepositModalProps) {
  const [accountId, setAccountId] = useState(initialAccountId || accounts[0]?.id || '');
  const [amount, setAmount] = useState('50000');
  const [memo, setMemo] = useState('SANDBOX LIQUIDITY ALLOCATION');
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Enter a valid deposit amount greater than zero.');
      return;
    }
    onDeposit(accountId, numeric, memo);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deposit-modal-title"
        className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 id="deposit-modal-title" className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Add Sandbox Funds
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Credit simulated liquidity into a treasury currency account.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="deposit-account" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Destination Account
            </label>
            <select
              id="deposit-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.currency} · {acc.name} ({formatCurrency(acc.balance, acc.currency)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="deposit-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Amount
            </label>
            <input
              id="deposit-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError('');
              }}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="deposit-memo" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Reference Memo
            </label>
            <input
              id="deposit-memo"
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              maxLength={70}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Credit Funds
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

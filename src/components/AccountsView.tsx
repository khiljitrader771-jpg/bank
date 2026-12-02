import { FormEvent, useState } from 'react';
import { ArrowRightLeft, Check, Copy, Plus } from 'lucide-react';
import { CURRENCY_META } from '../data/initialBankingData';
import { BankAccount } from '../types/banking';
import { formatCurrency, getFxRate } from '../utils/formatters';

interface AccountsViewProps {
  accounts: BankAccount[];
  onOpenDeposit: (accountId: string) => void;
  onConvertCurrency: (
    fromAccountId: string,
    toAccountId: string,
    amount: number
  ) => { ok: true } | { ok: false; error: string };
}

export function AccountsView({
  accounts,
  onOpenDeposit,
  onConvertCurrency,
}: AccountsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fromId, setFromId] = useState(accounts[0]?.id || '');
  const [toId, setToId] = useState(accounts[1]?.id || '');
  const [fxAmount, setFxAmount] = useState('10000');
  const [fxError, setFxError] = useState('');
  const [fxSuccess, setFxSuccess] = useState('');

  const fromAcc = accounts.find((a) => a.id === fromId) || accounts[0];
  const toAcc = accounts.find((a) => a.id === toId) || accounts[1];
  const rate = fromAcc && toAcc ? getFxRate(fromAcc.currency, toAcc.currency) : 1;
  const convertedPreview = (Number(fxAmount) || 0) * rate;

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleFxSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFxError('');
    setFxSuccess('');
    const result = onConvertCurrency(fromId, toId, Number(fxAmount));
    if (!result.ok) {
      setFxError(result.error);
      return;
    }
    setFxSuccess(
      `Converted ${formatCurrency(Number(fxAmount), fromAcc.currency)} to ${formatCurrency(convertedPreview, toAcc.currency)}.`
    );
  };

  const swapDirection = () => {
    const prevFrom = fromId;
    setFromId(toId);
    setToId(prevFrom);
    setFxError('');
    setFxSuccess('');
  };

  return (
    <div className="space-y-8">
      {/* Accounts Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {CURRENCY_META[acc.currency].label} · {acc.bankLocation}
                </p>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {acc.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenDeposit(acc.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Funds</span>
              </button>
            </div>

            <p className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatCurrency(acc.balance, acc.currency)}
            </p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">IBAN / Account Number</dt>
                <dd className="mt-1 flex items-center gap-2 font-mono text-slate-900 dark:text-slate-100">
                  <span className="truncate">{acc.ibanOrAccount}</span>
                  <button
                    type="button"
                    onClick={() => copyValue(`${acc.id}-iban`, acc.ibanOrAccount)}
                    aria-label={`Copy ${acc.currency} IBAN`}
                    className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                  >
                    {copiedId === `${acc.id}-iban` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">BIC / Routing</dt>
                <dd className="mt-1 flex items-center gap-2 font-mono text-slate-900 dark:text-slate-100">
                  <span>
                    {acc.bic} · {acc.routingCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue(`${acc.id}-bic`, acc.bic)}
                    aria-label={`Copy ${acc.currency} BIC`}
                    className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                  >
                    {copiedId === `${acc.id}-bic` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </section>

      {/* Instant FX Conversion Desk */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Internal FX Conversion Desk
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Rebalance liquidity across currency vaults at live reference mid-market rates.
            </p>
          </div>
          {fromAcc && toAcc && (
            <p className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              1 {fromAcc.currency} = {rate.toFixed(4)} {toAcc.currency}
            </p>
          )}
        </div>

        <form onSubmit={handleFxSubmit} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4">
            <label htmlFor="fx-from" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Sell Currency
            </label>
            <select
              id="fx-from"
              value={fromId}
              onChange={(e) => {
                setFromId(e.target.value);
                setFxError('');
                setFxSuccess('');
              }}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.currency} · {formatCurrency(acc.balance, acc.currency)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={swapDirection}
              aria-label="Swap conversion currencies"
              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ArrowRightLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="fx-to" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Buy Currency
            </label>
            <select
              id="fx-to"
              value={toId}
              onChange={(e) => {
                setToId(e.target.value);
                setFxError('');
                setFxSuccess('');
              }}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.currency} · {formatCurrency(acc.balance, acc.currency)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="fx-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Amount ({fromAcc?.currency})
            </label>
            <input
              id="fx-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={fxAmount}
              onChange={(e) => {
                setFxAmount(e.target.value);
                setFxError('');
                setFxSuccess('');
              }}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Estimated Settlement:{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {toAcc ? formatCurrency(convertedPreview, toAcc.currency) : '0.00'}
              </span>
            </div>

            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Execute FX Conversion
            </button>
          </div>
        </form>

        {fxError && (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400" role="alert">
            {fxError}
          </p>
        )}
        {fxSuccess && (
          <p className="mt-3 text-xs text-emerald-600 dark:text-emerald-400" role="status">
            {fxSuccess}
          </p>
        )}
      </section>
    </div>
  );
}

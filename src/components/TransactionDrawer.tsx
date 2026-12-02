import { useState } from 'react';
import { Check, Copy, Download, RotateCcw, CheckCircle2, X } from 'lucide-react';
import { Transaction } from '../types/banking';
import { formatCurrency, formatShortDateTime } from '../utils/formatters';
import { StatusLabel } from './StatusLabel';

interface TransactionDrawerProps {
  transaction: Transaction | null;
  onClose: () => void;
  onSettle: (txId: string) => void;
  onReverse: (txId: string) => void;
}

export function TransactionDrawer({
  transaction,
  onClose,
  onSettle,
  onReverse,
}: TransactionDrawerProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!transaction) return null;

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const downloadWireSummary = () => {
    const content = [
      'SQR400 TREASURY SANDBOX — TRANSACTION RECORD',
      '============================================',
      `Reference:         ${transaction.reference}`,
      `UETR:              ${transaction.uetr}`,
      `Timestamp:         ${transaction.timestamp}`,
      `Value Date:        ${transaction.valueDate}`,
      `Status:            ${transaction.status} (Sandbox Simulation)`,
      `Rail:              ${transaction.rail}`,
      `Direction:         ${transaction.direction}`,
      `Amount:            ${formatCurrency(transaction.amount, transaction.currency)}`,
      `Fee:               ${formatCurrency(transaction.fee, transaction.currency)}`,
      `Charge Bearer:     ${transaction.chargeBearer}`,
      `Counterparty:      ${transaction.counterpartyName}`,
      `Counterparty Bank: ${transaction.counterpartyBank}`,
      `Counterparty BIC:  ${transaction.counterpartyBic}`,
      `Account / IBAN:    ${transaction.counterpartyIban}`,
      `Remittance Info:   ${transaction.remittanceInfo}`,
      transaction.mt103Payload ? `\nSWIFT FIN PAYLOAD\n-----------------\n${transaction.mt103Payload}` : '',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${transaction.reference}-sandbox-record.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const signedAmount =
    transaction.direction === 'Credit'
      ? `+${formatCurrency(transaction.amount, transaction.currency)}`
      : `-${formatCurrency(transaction.amount, transaction.currency)}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Transaction details"
        className="relative z-10 w-full max-w-lg h-full bg-white dark:bg-[#0E131D] border-l border-slate-200 dark:border-slate-800 flex flex-col"
      >
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {transaction.reference}
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
              {transaction.counterpartyName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction drawer"
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex items-baseline justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Transfer Amount</p>
              <p
                className={`font-mono text-3xl font-semibold tabular-nums mt-1 ${
                  transaction.direction === 'Credit'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {signedAmount}
              </p>
            </div>
            <StatusLabel status={transaction.status} />
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Payment Rail</dt>
              <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">{transaction.rail}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Executed</dt>
              <dd className="mt-1 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatShortDateTime(transaction.timestamp)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Value Date</dt>
              <dd className="mt-1 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {transaction.valueDate}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Network Fee ({transaction.chargeBearer})</dt>
              <dd className="mt-1 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatCurrency(transaction.fee, transaction.currency)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Counterparty Bank &amp; BIC</dt>
              <dd className="mt-1 text-slate-900 dark:text-slate-100">
                {transaction.counterpartyBank} ·{' '}
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {transaction.counterpartyBic}
                </span>
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Account / IBAN</dt>
              <dd className="mt-1 flex items-center justify-between gap-2 font-mono text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                <span className="truncate">{transaction.counterpartyIban}</span>
                <button
                  type="button"
                  onClick={() => copyText('iban', transaction.counterpartyIban)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                  aria-label="Copy IBAN"
                >
                  {copiedKey === 'iban' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">SWIFT UETR Tracking ID</dt>
              <dd className="mt-1 flex items-center justify-between gap-2 font-mono text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                <span className="truncate">{transaction.uetr}</span>
                <button
                  type="button"
                  onClick={() => copyText('uetr', transaction.uetr)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                  aria-label="Copy UETR"
                >
                  {copiedKey === 'uetr' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Remittance Information</dt>
              <dd className="mt-1 text-slate-800 dark:text-slate-200">{transaction.remittanceInfo}</dd>
            </div>
          </dl>

          {transaction.mt103Payload && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Structured SWIFT FIN Payload (Sandbox)
                </h3>
                <button
                  type="button"
                  onClick={() => copyText('mt103', transaction.mt103Payload || '')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'mt103' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'mt103' ? 'Copied' : 'Copy Message'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-lg bg-slate-950 text-slate-200 font-mono text-xs leading-relaxed overflow-x-auto border border-slate-800">
                {transaction.mt103Payload}
              </pre>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-[#0B0F17]">
          <button
            type="button"
            onClick={downloadWireSummary}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Record (.txt)</span>
          </button>

          {transaction.status === 'Clearing' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onReverse(transaction.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reverse</span>
              </button>
              <button
                type="button"
                onClick={() => onSettle(transaction.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Settle Wire</span>
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

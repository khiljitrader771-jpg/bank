import { FormEvent, useEffect, useState } from 'react';
import { Check, Copy, Send } from 'lucide-react';
import {
  BankAccount,
  Beneficiary,
  ChargeBearer,
  Transaction,
  TransferRail,
  WireDraft,
} from '../types/banking';
import {
  buildMt103Message,
  formatCurrency,
  generateReference,
  generateUetr,
  getRailFee,
} from '../utils/formatters';

interface WireTransferViewProps {
  accounts: BankAccount[];
  beneficiaries: Beneficiary[];
  preselectedBeneficiary: Beneficiary | null;
  onSendWire: (draft: WireDraft) => { ok: true; transaction: Transaction } | { ok: false; error: string };
  onInspectTransaction: (tx: Transaction) => void;
}

const RAILS: TransferRail[] = ['SWIFT MT103', 'SWIFT MT202', 'SEPA Instant', 'Fedwire ACH'];
const CHARGE_BEARERS: { code: ChargeBearer; label: string }[] = [
  { code: 'OUR', label: 'OUR (Sender Pays All)' },
  { code: 'SHA', label: 'SHA (Shared Fees)' },
  { code: 'BEN', label: 'BEN (Beneficiary Pays)' },
];

export function WireTransferView({
  accounts,
  beneficiaries,
  preselectedBeneficiary,
  onSendWire,
  onInspectTransaction,
}: WireTransferViewProps) {
  const today = new Date().toISOString().slice(0, 10);

  const [sourceAccountId, setSourceAccountId] = useState(accounts[0]?.id || '');
  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [counterpartyName, setCounterpartyName] = useState('');
  const [counterpartyBank, setCounterpartyBank] = useState('');
  const [counterpartyIban, setCounterpartyIban] = useState('');
  const [counterpartyBic, setCounterpartyBic] = useState('');
  const [amount, setAmount] = useState('25000');
  const [rail, setRail] = useState<TransferRail>('SWIFT MT103');
  const [valueDate, setValueDate] = useState(today);
  const [chargeBearer, setChargeBearer] = useState<ChargeBearer>('OUR');
  const [remittanceInfo, setRemittanceInfo] = useState('INVOICE SETTLEMENT Q4 TREASURY');

  const [previewRef] = useState(() => generateReference());
  const [previewUetr] = useState(() => generateUetr());
  const [copiedMt103, setCopiedMt103] = useState(false);
  const [error, setError] = useState('');
  const [submittedTx, setSubmittedTx] = useState<Transaction | null>(null);

  useEffect(() => {
    if (preselectedBeneficiary) {
      applyBeneficiary(preselectedBeneficiary);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedBeneficiary]);

  const applyBeneficiary = (ben: Beneficiary) => {
    setBeneficiaryId(ben.id);
    setCounterpartyName(ben.name);
    setCounterpartyBank(ben.bankName);
    setCounterpartyIban(ben.ibanOrAccount);
    setCounterpartyBic(ben.bic);
    setRail(ben.defaultRail);
    const matchingAcc = accounts.find((a) => a.currency === ben.currency);
    if (matchingAcc) {
      setSourceAccountId(matchingAcc.id);
    }
    setError('');
  };

  const handleBeneficiarySelect = (id: string) => {
    setBeneficiaryId(id);
    if (!id) return;
    const found = beneficiaries.find((b) => b.id === id);
    if (found) {
      applyBeneficiary(found);
    }
  };

  const selectedAccount = accounts.find((a) => a.id === sourceAccountId) || accounts[0];
  const numericAmount = Number(amount) || 0;
  const fee = getRailFee(rail);
  const totalDebit = numericAmount + (chargeBearer === 'OUR' ? fee : 0);

  const liveMt103Preview = selectedAccount
    ? buildMt103Message({
        reference: previewRef,
        uetr: previewUetr,
        sourceAccount: selectedAccount,
        amount: numericAmount,
        valueDate,
        counterpartyName,
        counterpartyIban,
        counterpartyBic,
        chargeBearer,
        remittanceInfo,
        rail,
      })
    : '';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const result = onSendWire({
      sourceAccountId,
      beneficiaryId,
      counterpartyName,
      counterpartyBank,
      counterpartyIban,
      counterpartyBic,
      amount,
      rail,
      valueDate,
      chargeBearer,
      remittanceInfo,
    });

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setSubmittedTx(result.transaction);
  };

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(liveMt103Preview);
      setCopiedMt103(true);
      setTimeout(() => setCopiedMt103(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Wire Transfer Composer */}
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Wire Transfer Composer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Construct and dispatch simulated SWIFT, SEPA, or Fedwire transfers.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            Sandbox Execution
          </span>
        </div>

        {/* Settlement Rail Segmented Buttons */}
        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Clearing Rail
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {RAILS.map((item) => {
              const active = rail === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRail(item)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="wire-source" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Originating Account
            </label>
            <select
              id="wire-source"
              value={sourceAccountId}
              onChange={(e) => {
                setSourceAccountId(e.target.value);
                setError('');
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

          <div>
            <label htmlFor="wire-ben-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Saved Beneficiary (Optional)
            </label>
            <select
              id="wire-ben-select"
              value={beneficiaryId}
              onChange={(e) => handleBeneficiarySelect(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <option value="">Manual Counterparty Entry</option>
              {beneficiaries.map((ben) => (
                <option key={ben.id} value={ben.id}>
                  {ben.name} ({ben.currency})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="wire-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Beneficiary Name (Field 59)
            </label>
            <input
              id="wire-name"
              type="text"
              value={counterpartyName}
              onChange={(e) => {
                setCounterpartyName(e.target.value);
                setError('');
              }}
              placeholder="e.g. Nordic Freight & Logistics GmbH"
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="wire-bank" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Beneficiary Institution
            </label>
            <input
              id="wire-bank"
              type="text"
              value={counterpartyBank}
              onChange={(e) => setCounterpartyBank(e.target.value)}
              placeholder="e.g. Hanseatic Commercial Bank"
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="wire-iban" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Beneficiary IBAN / Account Number
            </label>
            <input
              id="wire-iban"
              type="text"
              value={counterpartyIban}
              onChange={(e) => {
                setCounterpartyIban(e.target.value);
                setError('');
              }}
              placeholder="DE44 5001 0517 5407 3249 31"
              className="w-full px-3 py-2.5 text-sm font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="wire-bic" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              SWIFT / BIC Code (Field 57A)
            </label>
            <input
              id="wire-bic"
              type="text"
              value={counterpartyBic}
              onChange={(e) => setCounterpartyBic(e.target.value.toUpperCase())}
              placeholder="HANSDEFFXXX"
              maxLength={11}
              className="w-full px-3 py-2.5 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="wire-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Amount ({selectedAccount?.currency})
            </label>
            <input
              id="wire-amount"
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
            <label htmlFor="wire-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Value Date (Field 32A)
            </label>
            <input
              id="wire-date"
              type="date"
              value={valueDate}
              onChange={(e) => setValueDate(e.target.value)}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="wire-charges" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Fee Bearer (Field 71A)
            </label>
            <select
              id="wire-charges"
              value={chargeBearer}
              onChange={(e) => setChargeBearer(e.target.value as ChargeBearer)}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {CHARGE_BEARERS.map((cb) => (
                <option key={cb.code} value={cb.code}>
                  {cb.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="wire-remittance" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Remittance Reference (Field 70)
          </label>
          <input
            id="wire-remittance"
            type="text"
            value={remittanceInfo}
            onChange={(e) => setRemittanceInfo(e.target.value)}
            maxLength={70}
            className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          />
        </div>

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
            {error}
          </p>
        )}

        {submittedTx && (
          <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
                Wire Dispatched ({submittedTx.reference})
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                Status: {submittedTx.status} · {formatCurrency(submittedTx.amount, submittedTx.currency)} to {submittedTx.counterpartyName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onInspectTransaction(submittedTx)}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-300 underline whitespace-nowrap shrink-0"
            >
              Inspect Wire Record
            </button>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
            <p>
              Network Fee:{' '}
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {selectedAccount ? formatCurrency(fee, selectedAccount.currency) : '0.00'}
              </span>
            </p>
            <p>
              Total Account Debit:{' '}
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                {selectedAccount ? formatCurrency(totalDebit, selectedAccount.currency) : '0.00'}
              </span>
            </p>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Dispatch Sandbox Wire</span>
          </button>
        </div>
      </form>

      {/* Right: Live SWIFT FIN Message Preview */}
      <div className="xl:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Live SWIFT FIN Structure
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Real-time ISO/MT field preview for {rail}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyPreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedMt103 ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedMt103 ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {rail === 'SWIFT MT103' || rail === 'SWIFT MT202' ? (
          <pre className="p-4 rounded-lg bg-slate-950 text-slate-200 font-mono text-xs leading-relaxed overflow-x-auto border border-slate-800">
            {liveMt103Preview}
          </pre>
        ) : (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <p className="font-medium text-slate-800 dark:text-slate-200">
              {rail} Domestic / Instant Clearing Format
            </p>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              {rail === 'SEPA Instant'
                ? 'Routes via SCT Inst ISO 20022 pacs.008 messaging with immediate finality in EUR.'
                : 'Routes via Fedwire Funds Service with same-day gross settlement in USD.'}
            </p>
            <div className="pt-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              <p>REF: {previewRef}</p>
              <p>UETR: {previewUetr}</p>
              <p>VALUE DATE: {valueDate}</p>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
          <p className="font-medium text-slate-700 dark:text-slate-300">Settlement Lifecycle</p>
          <p>
            SWIFT MT103 and MT202 wires enter the ledger as <span className="text-amber-600 dark:text-amber-400 font-medium">Clearing</span> so you can test manual settlement or reversal in the Ledger drawer. SEPA Instant and Fedwire ACH settle immediately.
          </p>
        </div>
      </div>
    </div>
  );
}

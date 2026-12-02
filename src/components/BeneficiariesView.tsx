import { FormEvent, useState } from 'react';
import { ArrowRight, Plus, Search, Trash2, X } from 'lucide-react';
import { Beneficiary, CurrencyCode, TransferRail } from '../types/banking';

interface BeneficiariesViewProps {
  beneficiaries: Beneficiary[];
  onAddBeneficiary: (ben: Omit<Beneficiary, 'id'>) => void;
  onDeleteBeneficiary: (id: string) => void;
  onSendWireTo: (ben: Beneficiary) => void;
}

export function BeneficiariesView({
  beneficiaries,
  onAddBeneficiary,
  onDeleteBeneficiary,
  onSendWireTo,
}: BeneficiariesViewProps) {
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [bankName, setBankName] = useState('');
  const [country, setCountry] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('EUR');
  const [ibanOrAccount, setIbanOrAccount] = useState('');
  const [bic, setBic] = useState('');
  const [defaultRail, setDefaultRail] = useState<TransferRail>('SWIFT MT103');
  const [category, setCategory] = useState('Corporate Vendor');
  const [error, setError] = useState('');

  const filtered = beneficiaries.filter((b) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      b.name.toLowerCase().includes(q) ||
      b.bankName.toLowerCase().includes(q) ||
      b.bic.toLowerCase().includes(q) ||
      b.country.toLowerCase().includes(q)
    );
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !bankName.trim() || !ibanOrAccount.trim() || !bic.trim()) {
      setError('Complete all counterparty routing fields before saving.');
      return;
    }
    onAddBeneficiary({
      name: name.trim(),
      bankName: bankName.trim(),
      country: country.trim() || 'International',
      currency,
      ibanOrAccount: ibanOrAccount.trim(),
      bic: bic.trim(),
      defaultRail,
      category: category.trim() || 'Counterparty',
    });
    setName('');
    setBankName('');
    setCountry('');
    setIbanOrAccount('');
    setBic('');
    setError('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter counterparties by name, country, or BIC..."
            aria-label="Filter beneficiaries"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Beneficiary</span>
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No beneficiaries found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Add a new counterparty with IBAN and SWIFT BIC details to initiate fast wires.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ben) => (
            <div
              key={ben.id}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {ben.category} · {ben.country} · {ben.currency}
                  </p>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                    {ben.name}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                    {ben.bankName}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteBeneficiary(ben.id)}
                  aria-label={`Remove ${ben.name}`}
                  className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="font-mono text-xs text-slate-600 dark:text-slate-300 space-y-0.5 min-w-0">
                  <p className="truncate">{ben.ibanOrAccount}</p>
                  <p className="text-slate-400 dark:text-slate-500">
                    BIC {ben.bic} · {ben.defaultRail}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSendWireTo(ben)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Send Wire</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-ben-title"
            className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 id="add-ben-title" className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                New Beneficiary Counterparty
              </h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                aria-label="Close modal"
                className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ben-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Legal Entity Name
                  </label>
                  <input
                    id="ben-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Zurich Meridian AG"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ben-bank" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Bank Name
                  </label>
                  <input
                    id="ben-bank"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. Alpine Commercial Bank"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ben-country" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Country
                  </label>
                  <input
                    id="ben-country"
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="Switzerland"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ben-currency" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Settlement Currency
                  </label>
                  <select
                    id="ben-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="CHF">CHF</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ben-iban" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    IBAN / Account Number
                  </label>
                  <input
                    id="ben-iban"
                    type="text"
                    value={ibanOrAccount}
                    onChange={(e) => setIbanOrAccount(e.target.value)}
                    placeholder="CH93 0076 2011 6238 5295 7"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ben-bic" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    SWIFT / BIC Code
                  </label>
                  <input
                    id="ben-bic"
                    type="text"
                    value={bic}
                    onChange={(e) => setBic(e.target.value.toUpperCase())}
                    placeholder="ALPCCHZZ80A"
                    maxLength={11}
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ben-rail" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Default Rail
                  </label>
                  <select
                    id="ben-rail"
                    value={defaultRail}
                    onChange={(e) => setDefaultRail(e.target.value as TransferRail)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="SWIFT MT103">SWIFT MT103</option>
                    <option value="SWIFT MT202">SWIFT MT202</option>
                    <option value="SEPA Instant">SEPA Instant</option>
                    <option value="Fedwire ACH">Fedwire ACH</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ben-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Category
                  </label>
                  <input
                    id="ben-cat"
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {error && (
                <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                >
                  Save Counterparty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

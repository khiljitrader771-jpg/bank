import { FormEvent, useState } from 'react';
import { Eye, EyeOff, Lock, Unlock } from 'lucide-react';
import { VirtualCard } from '../types/banking';
import { formatCurrency } from '../utils/formatters';

interface CardsViewProps {
  cards: VirtualCard[];
  onToggleFreeze: (cardId: string) => void;
  onUpdateLimit: (cardId: string, monthlyLimit: number) => void;
  onSimulateSpend: (
    cardId: string,
    merchant: string,
    amount: number
  ) => { ok: true } | { ok: false; error: string };
}

export function CardsView({
  cards,
  onToggleFreeze,
  onUpdateLimit,
  onSimulateSpend,
}: CardsViewProps) {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [selectedCardId, setSelectedCardId] = useState(cards[0]?.id || '');
  const [merchant, setMerchant] = useState('AWS Cloud Infrastructure');
  const [chargeAmount, setChargeAmount] = useState('450');
  const [chargeError, setChargeError] = useState('');
  const [chargeSuccess, setChargeSuccess] = useState('');

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSpendSubmit = (e: FormEvent) => {
    e.preventDefault();
    setChargeError('');
    setChargeSuccess('');
    const result = onSimulateSpend(selectedCardId, merchant, Number(chargeAmount));
    if (!result.ok) {
      setChargeError(result.error);
      return;
    }
    const card = cards.find((c) => c.id === selectedCardId);
    setChargeSuccess(
      `Authorized ${card ? formatCurrency(Number(chargeAmount), card.currency) : chargeAmount} at ${merchant}.`
    );
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {cards.map((card) => {
          const isRevealed = Boolean(revealedIds[card.id]);
          const pct = Math.min(100, Math.round((card.monthlySpent / Math.max(card.monthlyLimit, 1)) * 100));

          return (
            <div
              key={card.id}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-5"
            >
              {/* Geometric Card Visual */}
              <div
                className={`rounded-xl p-5 border flex flex-col justify-between h-44 transition-opacity ${
                  card.frozen
                    ? 'bg-slate-800 border-slate-700 text-slate-300 opacity-75'
                    : 'bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 border-slate-700 text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold tracking-tight">
                    SQR400 Corporate
                  </span>
                  <span className="font-mono text-[11px] text-slate-300">
                    {card.frozen ? 'Frozen' : card.network}
                  </span>
                </div>

                <div>
                  <p className="font-mono text-base tracking-wider tabular-nums">
                    {isRevealed ? card.fullPan : card.maskedPan}
                  </p>
                  <div className="flex items-center justify-between mt-3 text-xs text-slate-300">
                    <span>{card.holderName}</span>
                    <span className="font-mono tabular-nums">
                      EXP {card.expiry} · CVV {isRevealed ? card.cvv : '•••'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Controls */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {card.label}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Linked {card.currency} Account
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleReveal(card.id)}
                      aria-label={isRevealed ? 'Hide card details' : 'Reveal card details'}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFreeze(card.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        card.frozen
                          ? 'text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                          : 'text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {card.frozen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>{card.frozen ? 'Unfreeze' : 'Freeze'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Monthly Spend</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(card.monthlySpent, card.currency)} / {formatCurrency(card.monthlyLimit, card.currency)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full bg-emerald-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={`limit-${card.id}`}
                    className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    <span>Adjust Monthly Cap</span>
                    <span className="font-mono tabular-nums">{formatCurrency(card.monthlyLimit, card.currency)}</span>
                  </label>
                  <input
                    id={`limit-${card.id}`}
                    type="range"
                    min={5000}
                    max={100000}
                    step={2500}
                    value={card.monthlyLimit}
                    onChange={(e) => onUpdateLimit(card.id, Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Card Authorization Sandbox */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Simulate Card Authorization
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Test card spend limits, freeze enforcement, and instant ledger posting.
          </p>
        </div>

        <form onSubmit={handleSpendSubmit} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4">
            <label htmlFor="sim-card" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Virtual Card
            </label>
            <select
              id="sim-card"
              value={selectedCardId}
              onChange={(e) => {
                setSelectedCardId(e.target.value);
                setChargeError('');
                setChargeSuccess('');
              }}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            >
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  •••• {c.last4} · {c.label} ({c.currency})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="sim-merchant" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Merchant Descriptor
            </label>
            <input
              id="sim-merchant"
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="sim-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Amount
            </label>
            <input
              id="sim-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={chargeAmount}
              onChange={(e) => setChargeAmount(e.target.value)}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full px-4 py-2.5 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Authorize
            </button>
          </div>
        </form>

        {chargeError && (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400" role="alert">
            {chargeError}
          </p>
        )}
        {chargeSuccess && (
          <p className="mt-3 text-xs text-emerald-600 dark:text-emerald-400" role="status">
            {chargeSuccess}
          </p>
        )}
      </section>
    </div>
  );
}

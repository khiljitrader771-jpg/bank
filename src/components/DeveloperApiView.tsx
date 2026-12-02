import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiKeyRecord,
  ApiKeyScope,
  ApiPayoutResponse,
  BankAccount,
  ChargeBearer,
  CreatedApiKeyResponse,
  CurrencyCode,
  ExternalBankAccount,
  Transaction,
  TransferRail,
} from '../types/banking';
import { formatCurrency, formatShortDateTime, getRailFee } from '../utils/formatters';

interface DeveloperApiViewProps {
  accounts: BankAccount[];
  apiKeys: ApiKeyRecord[];
  externalBanks: ExternalBankAccount[];
  gatewayConfigured: boolean;
  onCreateApiKey: (params: {
    label: string;
    environment: 'sandbox' | 'live_bridge';
    scopes: ApiKeyScope[];
  }) => Promise<{ ok: true; created: CreatedApiKeyResponse } | { ok: false; error: string }>;
  onToggleApiKey: (id: string, active: boolean) => Promise<void>;
  onRevokeApiKey: (id: string) => Promise<void>;
  onAddExternalBank: (params: {
    holderName: string;
    bankName: string;
    country: string;
    currency: CurrencyCode;
    accountNumberOrIban: string;
    routingOrSortCode: string;
    swiftBic: string;
    rail: TransferRail;
  }) => Promise<{ ok: true; externalBank: ExternalBankAccount } | { ok: false; error: string }>;
  onDeleteExternalBank: (id: string) => Promise<void>;
  onExecuteApiPayout: (params: {
    endpoint: 'withdrawals' | 'transfers';
    apiKey: string;
    apiSecret: string;
    sourceAccountId: string;
    amount: number;
    rail: TransferRail;
    chargeBearer: ChargeBearer;
    memo: string;
    externalBankId?: string;
    destinationBank?: {
      holderName: string;
      bankName: string;
      accountNumberOrIban: string;
      routingOrSortCode: string;
      swiftBic: string;
    };
  }) => Promise<{ status: number; body: ApiPayoutResponse | { ok: false; error: string } }>;
  onInspectTransaction: (tx: Transaction) => void;
}

const ALL_SCOPES: { id: ApiKeyScope; label: string }[] = [
  { id: 'accounts:read', label: 'accounts:read' },
  { id: 'ledger:read', label: 'ledger:read' },
  { id: 'withdrawals:write', label: 'withdrawals:write' },
  { id: 'transfers:write', label: 'transfers:write' },
];

const RAILS: TransferRail[] = ['Fedwire ACH', 'SEPA Instant', 'SWIFT MT103', 'SWIFT MT202'];

export function DeveloperApiView({
  accounts,
  apiKeys,
  externalBanks,
  gatewayConfigured,
  onCreateApiKey,
  onToggleApiKey,
  onRevokeApiKey,
  onAddExternalBank,
  onDeleteExternalBank,
  onExecuteApiPayout,
  onInspectTransaction,
}: DeveloperApiViewProps) {
  // Key creation state
  const [showCreateKey, setShowCreateKey] = useState(false);
  const [keyLabel, setKeyLabel] = useState('Treasury Payout Integration');
  const [keyEnv, setKeyEnv] = useState<'sandbox' | 'live_bridge'>('sandbox');
  const [keyScopes, setKeyScopes] = useState<ApiKeyScope[]>([
    'accounts:read',
    'ledger:read',
    'withdrawals:write',
    'transfers:write',
  ]);
  const [keyError, setKeyError] = useState('');
  const [isCreatingKey, setIsCreatingKey] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<CreatedApiKeyResponse | null>(null);

  // Linked bank modal state
  const [showAddBank, setShowAddBank] = useState(false);
  const [bankHolder, setBankHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankCountry, setBankCountry] = useState('United States');
  const [bankCurrency, setBankCurrency] = useState<CurrencyCode>('USD');
  const [bankAccountNum, setBankAccountNum] = useState('');
  const [bankRouting, setBankRouting] = useState('');
  const [bankBic, setBankBic] = useState('');
  const [bankRail, setBankRail] = useState<TransferRail>('Fedwire ACH');
  const [bankError, setBankError] = useState('');
  const [isSavingBank, setIsSavingBank] = useState(false);

  // Payout workbench state
  const [endpoint, setEndpoint] = useState<'withdrawals' | 'transfers'>('withdrawals');
  const [sourceAccountId, setSourceAccountId] = useState(accounts[0]?.id || '');
  const [selectedExternalBankId, setSelectedExternalBankId] = useState(
    externalBanks[0]?.id || 'manual'
  );
  const [manualHolder, setManualHolder] = useState('');
  const [manualBank, setManualBank] = useState('');
  const [manualAccountNum, setManualAccountNum] = useState('');
  const [manualRouting, setManualRouting] = useState('');
  const [manualBic, setManualBic] = useState('');
  const [amount, setAmount] = useState('5000');
  const [rail, setRail] = useState<TransferRail>('Fedwire ACH');
  const [chargeBearer, setChargeBearer] = useState<ChargeBearer>('OUR');
  const [memo, setMemo] = useState('TREASURY SANDBOX WITHDRAWAL');

  // Auth inputs (kept strictly in React state memory)
  const [authApiKey, setAuthApiKey] = useState('');
  const [authApiSecret, setAuthApiSecret] = useState('');
  const [showSecretInput, setShowSecretInput] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [execResponse, setExecResponse] = useState<{
    status: number;
    body: ApiPayoutResponse | { ok: false; error: string };
  } | null>(null);

  // Code snippet state
  const [codeLang, setCodeLang] = useState<'curl' | 'typescript'>('curl');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const toggleScope = (scope: ApiKeyScope) => {
    setKeyScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreateKey = async (e: FormEvent) => {
    e.preventDefault();
    setKeyError('');
    setIsCreatingKey(true);
    const result = await onCreateApiKey({
      label: keyLabel,
      environment: keyEnv,
      scopes: keyScopes,
    });
    setIsCreatingKey(false);

    if (!result.ok) {
      setKeyError(result.error);
      return;
    }

    setNewlyCreatedKey(result.created);
    setShowCreateKey(false);
  };

  const handleLoadCredentials = (apiKey: string, secretKey: string) => {
    setAuthApiKey(apiKey);
    setAuthApiSecret(secretKey);
  };

  const handleAddExternalBank = async (e: FormEvent) => {
    e.preventDefault();
    setBankError('');
    setIsSavingBank(true);
    const result = await onAddExternalBank({
      holderName: bankHolder,
      bankName,
      country: bankCountry,
      currency: bankCurrency,
      accountNumberOrIban: bankAccountNum,
      routingOrSortCode: bankRouting,
      swiftBic: bankBic,
      rail: bankRail,
    });
    setIsSavingBank(false);

    if (!result.ok) {
      setBankError(result.error);
      return;
    }

    setSelectedExternalBankId(result.externalBank.id);
    setRail(result.externalBank.rail);
    const matchingAcc = accounts.find((a) => a.currency === result.externalBank.currency);
    if (matchingAcc) setSourceAccountId(matchingAcc.id);
    setBankHolder('');
    setBankName('');
    setBankAccountNum('');
    setBankRouting('');
    setBankBic('');
    setShowAddBank(false);
  };

  const selectedSourceAccount = accounts.find((a) => a.id === sourceAccountId) || accounts[0];
  const selectedExternalBank =
    selectedExternalBankId !== 'manual'
      ? externalBanks.find((b) => b.id === selectedExternalBankId)
      : undefined;

  const handleSelectExternalBank = (id: string) => {
    setSelectedExternalBankId(id);
    const found = externalBanks.find((b) => b.id === id);
    if (found) {
      setRail(found.rail);
      const matchingAcc = accounts.find((a) => a.currency === found.currency);
      if (matchingAcc) setSourceAccountId(matchingAcc.id);
    }
  };

  const handleExecutePayout = async (e: FormEvent) => {
    e.preventDefault();
    setIsExecuting(true);
    setExecResponse(null);
    const result = await onExecuteApiPayout({
      endpoint,
      apiKey: authApiKey,
      apiSecret: authApiSecret,
      sourceAccountId,
      amount: Number(amount),
      rail,
      chargeBearer,
      memo,
      ...(selectedExternalBank
        ? { externalBankId: selectedExternalBank.id }
        : {
            destinationBank: {
              holderName: manualHolder,
              bankName: manualBank,
              accountNumberOrIban: manualAccountNum,
              routingOrSortCode: manualRouting,
              swiftBic: manualBic,
            },
          }),
    });
    setIsExecuting(false);
    setExecResponse(result);
  };

  const requestPayload = useMemo(() => {
    const base: Record<string, unknown> = {
      sourceAccountId,
      amount: Number(amount) || 0,
      rail,
      chargeBearer,
      memo,
    };
    if (selectedExternalBank) {
      base.externalBankId = selectedExternalBank.id;
    } else {
      base.destinationBank = {
        holderName: manualHolder || 'Jane Doe Operating LLC',
        bankName: manualBank || 'JPMorgan Chase Bank, N.A.',
        accountNumberOrIban: manualAccountNum || '00048291044821',
        routingOrSortCode: manualRouting || '021000021',
        swiftBic: manualBic || 'CHASUS33XXX',
      };
    }
    return base;
  }, [
    sourceAccountId,
    amount,
    rail,
    chargeBearer,
    memo,
    selectedExternalBank,
    manualHolder,
    manualBank,
    manualAccountNum,
    manualRouting,
    manualBic,
  ]);

  const originUrl = useMemo(() => {
    try {
      return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    } catch {
      return 'http://localhost:3000';
    }
  }, []);
  const snippetKey = authApiKey.trim() || 'sqr_test_your_api_key';
  const snippetSecret = authApiSecret.trim() ? 'sqr_sec_••••••••••••' : '<YOUR_API_SECRET>';

  const codeSnippet = useMemo(() => {
    const pathUrl = `${originUrl}/api/v1/${endpoint}`;
    const bodyStr = JSON.stringify(requestPayload, null, 2);

    if (codeLang === 'curl') {
      return `curl -X POST "${pathUrl}" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${snippetKey}" \\
  -H "X-API-Secret: ${snippetSecret}" \\
  -d '${bodyStr}'`;
    }

    return `const response = await fetch("${pathUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": process.env.SQR400_API_KEY!,
    "X-API-Secret": process.env.SQR400_API_SECRET!,
  },
  body: JSON.stringify(${bodyStr}),
});

const result = await response.json();
console.log(result);`;
  }, [originUrl, endpoint, requestPayload, codeLang, snippetKey, snippetSecret]);

  const fee = getRailFee(rail);
  const numericAmount = Number(amount) || 0;
  const totalDebit = numericAmount + (chargeBearer === 'OUR' ? fee : 0);

  return (
    <div className="space-y-8">
      {/* Scope & Settlement Disclosure */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Programmatic API &amp; External Bank Rail Bridge
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            API keys and secret keys authenticate real HTTP requests to{' '}
            <span className="font-mono text-slate-800 dark:text-slate-200">/api/v1/withdrawals</span> and{' '}
            <span className="font-mono text-slate-800 dark:text-slate-200">/api/v1/transfers</span>.
            Account balances in SQR400 are simulated sandbox funds: payouts settle inside the sandbox ledger unless a licensed external payout gateway webhook (<span className="font-mono">PAYOUT_GATEWAY_URL</span>) is configured in server environment secrets.
          </p>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-300 shrink-0">
          <span>Gateway Status: </span>
          <span
            className={`font-medium ${
              gatewayConfigured
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {gatewayConfigured ? 'External HTTPS Gateway Configured' : 'Sandbox Simulation Mode'}
          </span>
        </div>
      </section>

      {/* One-Time Secret Reveal Box */}
      {newlyCreatedKey && (
        <section
          aria-live="polite"
          className="bg-white dark:bg-[#111827] border border-emerald-500/60 dark:border-emerald-700 rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                API Key Pair Generated · Save Secret Key Now
              </p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {newlyCreatedKey.record.label}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                For security, the secret key is hashed on the server with scrypt and will never be displayed again after you close this panel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNewlyCreatedKey(null)}
              aria-label="Dismiss secret reveal"
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                API Key (X-API-Key)
              </span>
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-xs text-slate-900 dark:text-slate-100">
                <span className="truncate">{newlyCreatedKey.record.apiKey}</span>
                <button
                  type="button"
                  onClick={() => copyText('new-pk', newlyCreatedKey.record.apiKey)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                  aria-label="Copy new API key"
                >
                  {copiedId === 'new-pk' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Secret Key (X-API-Secret)
              </span>
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-xs text-slate-900 dark:text-slate-100">
                <span className="truncate">{newlyCreatedKey.secretKey}</span>
                <button
                  type="button"
                  onClick={() => copyText('new-sk', newlyCreatedKey.secretKey)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                  aria-label="Copy new secret key"
                >
                  {copiedId === 'new-sk' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Scopes: {newlyCreatedKey.record.scopes.join(' · ')}
            </span>
            <button
              type="button"
              onClick={() =>
                handleLoadCredentials(newlyCreatedKey.record.apiKey, newlyCreatedKey.secretKey)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Load Credentials into Workbench</span>
            </button>
          </div>
        </section>
      )}

      {/* Section 1: API Keys & Secrets */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              API Keys &amp; Secrets
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Issue scoped credentials for automated withdrawals, transfers, and ledger queries.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowCreateKey((prev) => !prev);
              setKeyError('');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreateKey ? 'Close Form' : 'Create API Key & Secret'}</span>
          </button>
        </div>

        {showCreateKey && (
          <form
            onSubmit={handleCreateKey}
            className="p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="api-key-label"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Key Label
                </label>
                <input
                  id="api-key-label"
                  type="text"
                  value={keyLabel}
                  onChange={(e) => setKeyLabel(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. Treasury Settlement Worker"
                  className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Environment Profile
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setKeyEnv('sandbox')}
                    className={`px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      keyEnv === 'sandbox'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    Sandbox (sqr_test_)
                  </button>
                  <button
                    type="button"
                    onClick={() => setKeyEnv('live_bridge')}
                    className={`px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      keyEnv === 'live_bridge'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    Gateway Bridge (sqr_live_)
                  </button>
                </div>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Permissions / Scopes
              </span>
              <div className="flex flex-wrap gap-2">
                {ALL_SCOPES.map((scope) => {
                  const selected = keyScopes.includes(scope.id);
                  return (
                    <button
                      key={scope.id}
                      type="button"
                      onClick={() => toggleScope(scope.id)}
                      className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {scope.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {keyError && (
              <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                {keyError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCreateKey(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreatingKey}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {isCreatingKey ? 'Generating...' : 'Generate Key Pair'}
              </button>
            </div>
          </form>
        )}

        {apiKeys.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <KeyRound className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No API keys issued yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Generate an API key and secret key pair to authenticate withdrawals and external bank transfers via the REST workbench or cURL.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateKey(true)}
              className="px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors"
            >
              Generate First API Key
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6">Label</th>
                  <th className="py-3 px-4">API Key</th>
                  <th className="py-3 px-4">Secret Mask</th>
                  <th className="py-3 px-4">Scopes</th>
                  <th className="py-3 px-4 text-right">Requests</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                {apiKeys.map((k) => (
                  <tr key={k.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-6">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{k.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {k.environment === 'live_bridge' ? 'Gateway Bridge' : 'Sandbox'} · Created{' '}
                        {formatShortDateTime(k.createdAt)}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <span>{k.apiKey}</span>
                        <button
                          type="button"
                          onClick={() => copyText(k.id, k.apiKey)}
                          aria-label={`Copy ${k.label} API key`}
                          className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                        >
                          {copiedId === k.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {k.secretPrefix}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {k.scopes.join(' · ')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {k.requestCount}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          k.active
                            ? 'font-medium text-emerald-600 dark:text-emerald-400'
                            : 'font-medium text-slate-500 dark:text-slate-400'
                        }
                      >
                        {k.active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void onToggleApiKey(k.id, !k.active)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors"
                        >
                          {k.active ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRevokeApiKey(k.id)}
                          className="px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md transition-colors"
                        >
                          Revoke
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 2: External Bank Accounts & Withdraw / Transfer Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Linked External Banks + Execution Form */}
        <div className="xl:col-span-7 space-y-6">
          {/* Linked External Banks */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Linked External Bank Accounts
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Target checking, IBAN, and SWIFT accounts for API withdrawals and transfers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddBank(true);
                  setBankError('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Link Bank Account</span>
              </button>
            </div>

            {externalBanks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No external bank accounts linked yet. Link a destination account or enter bank coordinates manually below.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {externalBanks.map((bank) => {
                  const isSelected = selectedExternalBankId === bank.id;
                  return (
                    <div
                      key={bank.id}
                      onClick={() => handleSelectExternalBank(bank.id)}
                      className={`p-4 rounded-lg border cursor-pointer transition-colors flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {bank.currency} · {bank.rail}
                          </p>
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                            {bank.bankName}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                            {bank.holderName}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onDeleteExternalBank(bank.id);
                            if (selectedExternalBankId === bank.id) {
                              setSelectedExternalBankId('manual');
                            }
                          }}
                          aria-label={`Remove ${bank.bankName}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {bank.accountNumberOrIban} · {bank.swiftBic}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Authenticated Withdraw & Transfer Execution Form */}
          <form
            onSubmit={handleExecutePayout}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Withdraw &amp; Transfer Funds via API
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Dispatch an authenticated REST payout from a sandbox vault to an external bank account.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setEndpoint('withdrawals');
                    setMemo('TREASURY SANDBOX WITHDRAWAL');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    endpoint === 'withdrawals'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Withdraw
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEndpoint('transfers');
                    setMemo('API EXTERNAL BANK TRANSFER');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    endpoint === 'transfers'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Transfer
                </button>
              </div>
            </div>

            {/* API Key + Secret Auth Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="payout-api-key"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  X-API-Key Header
                </label>
                <input
                  id="payout-api-key"
                  type="text"
                  value={authApiKey}
                  onChange={(e) => setAuthApiKey(e.target.value)}
                  placeholder="sqr_test_..."
                  className="w-full px-3 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="payout-api-secret"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  X-API-Secret Header
                </label>
                <div className="relative">
                  <input
                    id="payout-api-secret"
                    type={showSecretInput ? 'text' : 'password'}
                    value={authApiSecret}
                    onChange={(e) => setAuthApiSecret(e.target.value)}
                    placeholder="sqr_sec_..."
                    className="w-full pl-3 pr-9 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretInput((prev) => !prev)}
                    aria-label={showSecretInput ? 'Hide API secret' : 'Show API secret'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showSecretInput ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="payout-source"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Source Sandbox Vault
                </label>
                <select
                  id="payout-source"
                  value={sourceAccountId}
                  onChange={(e) => setSourceAccountId(e.target.value)}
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
                <label
                  htmlFor="payout-target"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Destination External Bank
                </label>
                <select
                  id="payout-target"
                  value={selectedExternalBankId}
                  onChange={(e) => handleSelectExternalBank(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {externalBanks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bankName} ({b.currency}) · {b.accountNumberOrIban.slice(-4)}
                    </option>
                  ))}
                  <option value="manual">Manual Bank Coordinates</option>
                </select>
              </div>
            </div>

            {selectedExternalBankId === 'manual' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label
                    htmlFor="manual-holder"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Account Holder Name
                  </label>
                  <input
                    id="manual-holder"
                    type="text"
                    value={manualHolder}
                    onChange={(e) => setManualHolder(e.target.value)}
                    placeholder="e.g. Elena Vance"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-bank"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Receiving Bank Name
                  </label>
                  <input
                    id="manual-bank"
                    type="text"
                    value={manualBank}
                    onChange={(e) => setManualBank(e.target.value)}
                    placeholder="e.g. Citibank N.A."
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-acct"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Account Number / IBAN
                  </label>
                  <input
                    id="manual-acct"
                    type="text"
                    value={manualAccountNum}
                    onChange={(e) => setManualAccountNum(e.target.value)}
                    placeholder="00048291044821"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="manual-routing"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Routing / Sort
                    </label>
                    <input
                      id="manual-routing"
                      type="text"
                      value={manualRouting}
                      onChange={(e) => setManualRouting(e.target.value)}
                      placeholder="021000021"
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="manual-bic"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      SWIFT BIC
                    </label>
                    <input
                      id="manual-bic"
                      type="text"
                      value={manualBic}
                      onChange={(e) => setManualBic(e.target.value.toUpperCase())}
                      placeholder="CITIUS33XXX"
                      className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="payout-amount"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Amount ({selectedSourceAccount?.currency})
                </label>
                <input
                  id="payout-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="payout-rail"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Clearing Rail
                </label>
                <select
                  id="payout-rail"
                  value={rail}
                  onChange={(e) => setRail(e.target.value as TransferRail)}
                  className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {RAILS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="payout-bearer"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Fee Bearer
                </label>
                <select
                  id="payout-bearer"
                  value={chargeBearer}
                  onChange={(e) => setChargeBearer(e.target.value as ChargeBearer)}
                  className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="OUR">OUR (Sender Pays)</option>
                  <option value="SHA">SHA (Shared)</option>
                  <option value="BEN">BEN (Beneficiary)</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="payout-memo"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Memo / Remittance Reference
              </label>
              <input
                id="payout-memo"
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                maxLength={70}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                <p>
                  Rail Fee:{' '}
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {selectedSourceAccount ? formatCurrency(fee, selectedSourceAccount.currency) : '0.00'}
                  </span>
                </p>
                <p>
                  Total Sandbox Debit:{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                    {selectedSourceAccount ? formatCurrency(totalDebit, selectedSourceAccount.currency) : '0.00'}
                  </span>
                </p>
              </div>

              <button
                type="submit"
                disabled={isExecuting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>
                  {isExecuting
                    ? 'Dispatching...'
                    : endpoint === 'withdrawals'
                      ? 'Execute API Withdrawal'
                      : 'Execute API Transfer'}
                </span>
              </button>
            </div>
          </form>
        </div>

        {/* Right: Code Snippet & Live HTTP Response */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  API Request Preview
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                  POST /api/v1/{endpoint}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setCodeLang('curl')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      codeLang === 'curl'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    cURL
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeLang('typescript')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      codeLang === 'typescript'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    TypeScript
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => copyText('snippet', codeSnippet)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedId === 'snippet' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === 'snippet' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <pre className="p-4 rounded-lg bg-slate-950 text-slate-200 font-mono text-xs leading-relaxed overflow-x-auto border border-slate-800">
              {codeSnippet}
            </pre>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <p className="font-medium text-slate-700 dark:text-slate-300">Available Read Endpoints</p>
              <p className="font-mono text-[11px]">GET /api/v1/accounts · Scope: accounts:read</p>
              <p className="font-mono text-[11px]">GET /api/v1/transactions · Scope: ledger:read</p>
            </div>
          </section>

          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Live HTTP Response
              </h2>
              {execResponse && (
                <span
                  className={`font-mono text-xs font-medium tabular-nums ${
                    execResponse.status >= 200 && execResponse.status < 300
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  HTTP {execResponse.status}
                </span>
              )}
            </div>

            {!execResponse ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Generate an API key pair, load the credentials into the workbench, and submit a withdrawal or transfer to inspect the authenticated server response.
              </p>
            ) : (
              <div className="space-y-3">
                {execResponse.body.ok && 'transaction' in execResponse.body && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                    <span>
                      Recorded {execResponse.body.transaction.reference} ·{' '}
                      {execResponse.body.mode === 'gateway_forwarded'
                        ? 'Gateway Forwarded'
                        : 'Sandbox Ledger Settled'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (execResponse.body.ok && 'transaction' in execResponse.body) {
                          onInspectTransaction(execResponse.body.transaction);
                        }
                      }}
                      className="inline-flex items-center gap-1 underline font-medium whitespace-nowrap shrink-0"
                    >
                      <span>Inspect Ledger Entry</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <pre className="p-4 rounded-lg bg-slate-950 text-slate-200 font-mono text-xs leading-relaxed overflow-x-auto max-h-80 border border-slate-800">
                  {JSON.stringify(execResponse.body, null, 2)}
                </pre>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal: Link External Bank Account */}
      {showAddBank && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="link-bank-title"
            className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2
                  id="link-bank-title"
                  className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
                >
                  Link External Bank Account
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddBank(false)}
                aria-label="Close modal"
                className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddExternalBank} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="ext-holder"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Account Holder Name
                  </label>
                  <input
                    id="ext-holder"
                    type="text"
                    value={bankHolder}
                    onChange={(e) => setBankHolder(e.target.value)}
                    placeholder="e.g. Acme Treasury LLC"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ext-bank"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Bank Institution Name
                  </label>
                  <input
                    id="ext-bank"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. Bank of America"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ext-country"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Country
                  </label>
                  <input
                    id="ext-country"
                    type="text"
                    value={bankCountry}
                    onChange={(e) => setBankCountry(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ext-currency"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Settlement Currency
                  </label>
                  <select
                    id="ext-currency"
                    value={bankCurrency}
                    onChange={(e) => setBankCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="CHF">CHF</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="ext-account"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Account Number / IBAN
                  </label>
                  <input
                    id="ext-account"
                    type="text"
                    value={bankAccountNum}
                    onChange={(e) => setBankAccountNum(e.target.value)}
                    placeholder="00048291044821"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ext-routing"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    ABA Routing / Sort Code
                  </label>
                  <input
                    id="ext-routing"
                    type="text"
                    value={bankRouting}
                    onChange={(e) => setBankRouting(e.target.value)}
                    placeholder="021000021"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ext-bic"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    SWIFT / BIC Code
                  </label>
                  <input
                    id="ext-bic"
                    type="text"
                    value={bankBic}
                    onChange={(e) => setBankBic(e.target.value.toUpperCase())}
                    placeholder="BOFAUS3NXXX"
                    maxLength={11}
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ext-rail"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Preferred Rail
                  </label>
                  <select
                    id="ext-rail"
                    value={bankRail}
                    onChange={(e) => setBankRail(e.target.value as TransferRail)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {RAILS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {bankError && (
                <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                  {bankError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddBank(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingBank}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {isSavingBank ? 'Linking...' : 'Save Bank Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

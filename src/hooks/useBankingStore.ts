import { useCallback, useEffect, useState } from 'react';
import {
  INITIAL_ACCOUNTS,
  INITIAL_BENEFICIARIES,
  INITIAL_CARDS,
  INITIAL_TRANSACTIONS,
} from '../data/initialBankingData';
import {
  ApiKeyRecord,
  ApiKeyScope,
  ApiPayoutResponse,
  BankAccount,
  Beneficiary,
  ChargeBearer,
  CreatedApiKeyResponse,
  CurrencyCode,
  ExternalBankAccount,
  Transaction,
  TransferRail,
  VirtualCard,
  WireDraft,
} from '../types/banking';
import {
  buildMt103Message,
  generateReference,
  generateUetr,
  getFxRate,
  getRailFee,
} from '../utils/formatters';

interface SandboxState {
  accounts: BankAccount[];
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  cards: VirtualCard[];
  externalBanks: ExternalBankAccount[];
  apiKeys: ApiKeyRecord[];
  gatewayConfigured: boolean;
}

const DEFAULT_STATE: SandboxState = {
  accounts: INITIAL_ACCOUNTS,
  transactions: INITIAL_TRANSACTIONS,
  beneficiaries: INITIAL_BENEFICIARIES,
  cards: INITIAL_CARDS,
  externalBanks: [],
  apiKeys: [],
  gatewayConfigured: false,
};

export function useBankingStore() {
  const [state, setState] = useState<SandboxState>(DEFAULT_STATE);

  const applyServerState = useCallback((next?: Partial<SandboxState>) => {
    if (!next || !Array.isArray(next.accounts)) return;
    setState((prev) => ({
      accounts: next.accounts ?? prev.accounts,
      transactions: next.transactions ?? prev.transactions,
      beneficiaries: next.beneficiaries ?? prev.beneficiaries,
      cards: next.cards ?? prev.cards,
      externalBanks: next.externalBanks ?? prev.externalBanks,
      apiKeys: next.apiKeys ?? prev.apiKeys,
      gatewayConfigured:
        typeof next.gatewayConfigured === 'boolean'
          ? next.gatewayConfigured
          : prev.gatewayConfigured,
    }));
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch('/api/sandbox/state');
      if (res.ok) {
        const data = (await res.json()) as SandboxState;
        applyServerState(data);
      }
    } catch {
      // Keep local fallback state if backend is momentarily unreachable
    }
  }, [applyServerState]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const sendWire = (
    draft: WireDraft
  ): { ok: true; transaction: Transaction } | { ok: false; error: string } => {
    const amount = Number(draft.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Enter a valid transfer amount greater than zero.' };
    }
    if (!draft.counterpartyName.trim()) {
      return { ok: false, error: 'Beneficiary name is required.' };
    }
    if (!draft.counterpartyIban.trim()) {
      return { ok: false, error: 'Beneficiary IBAN or account number is required.' };
    }

    const sourceAccount = state.accounts.find((a) => a.id === draft.sourceAccountId);
    if (!sourceAccount) {
      return { ok: false, error: 'Source account not found.' };
    }

    const fee = getRailFee(draft.rail);
    const totalDebit = amount + (draft.chargeBearer === 'OUR' ? fee : 0);
    if (totalDebit > sourceAccount.balance) {
      return { ok: false, error: 'Insufficient funds in the selected source account.' };
    }

    const reference = generateReference();
    const uetr = generateUetr();
    const status =
      draft.rail === 'SEPA Instant' || draft.rail === 'Fedwire ACH' ? 'Settled' : 'Clearing';
    const mt103Payload =
      draft.rail === 'SWIFT MT103' || draft.rail === 'SWIFT MT202'
        ? buildMt103Message({
            reference,
            uetr,
            sourceAccount,
            amount,
            valueDate: draft.valueDate,
            counterpartyName: draft.counterpartyName,
            counterpartyIban: draft.counterpartyIban,
            counterpartyBic: draft.counterpartyBic,
            chargeBearer: draft.chargeBearer,
            remittanceInfo: draft.remittanceInfo,
            rail: draft.rail,
          })
        : undefined;

    const newTx: Transaction = {
      id: `tx-${Date.now()}`,
      reference,
      uetr,
      timestamp: new Date().toISOString(),
      valueDate: draft.valueDate,
      accountId: sourceAccount.id,
      currency: sourceAccount.currency,
      amount,
      fee,
      direction: 'Debit',
      rail: draft.rail,
      status,
      counterpartyName: draft.counterpartyName.trim(),
      counterpartyBank: draft.counterpartyBank.trim() || 'Correspondent Bank',
      counterpartyIban: draft.counterpartyIban.trim().toUpperCase(),
      counterpartyBic: draft.counterpartyBic.trim().toUpperCase() || 'CHASUS33XXX',
      chargeBearer: draft.chargeBearer,
      remittanceInfo: draft.remittanceInfo.trim() || 'TREASURY WIRE TRANSFER',
      mt103Payload,
    };

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((acc) =>
        acc.id === sourceAccount.id
          ? { ...acc, balance: Number((acc.balance - totalDebit).toFixed(2)) }
          : acc
      ),
      transactions: [newTx, ...prev.transactions],
    }));

    void fetch('/api/sandbox/wires', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});

    return { ok: true, transaction: newTx };
  };

  const settleTransaction = (txId: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) =>
        tx.id === txId && tx.status === 'Clearing' ? { ...tx, status: 'Settled' } : tx
      ),
    }));
    void fetch(`/api/sandbox/transactions/${encodeURIComponent(txId)}/settle`, {
      method: 'POST',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});
  };

  const reverseTransaction = (txId: string) => {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === txId);
      if (!target || target.status !== 'Clearing') return prev;
      const refund =
        target.direction === 'Debit'
          ? target.amount + (target.chargeBearer === 'OUR' ? target.fee : 0)
          : 0;

      return {
        ...prev,
        accounts: prev.accounts.map((acc) =>
          acc.id === target.accountId
            ? { ...acc, balance: Number((acc.balance + refund).toFixed(2)) }
            : acc
        ),
        transactions: prev.transactions.map((tx) =>
          tx.id === txId ? { ...tx, status: 'Reversed' } : tx
        ),
      };
    });
    void fetch(`/api/sandbox/transactions/${encodeURIComponent(txId)}/reverse`, {
      method: 'POST',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});
  };

  const depositFunds = (accountId: string, amount: number, memo: string) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc) return;

    const depositTx: Transaction = {
      id: `tx-${Date.now()}`,
      reference: generateReference(),
      uetr: generateUetr(),
      timestamp: new Date().toISOString(),
      valueDate: new Date().toISOString().slice(0, 10),
      accountId: acc.id,
      currency: acc.currency,
      amount,
      fee: 0,
      direction: 'Credit',
      rail: 'Sandbox Deposit',
      status: 'Settled',
      counterpartyName: 'SQR400 Sandbox Liquidity Desk',
      counterpartyBank: acc.bankName,
      counterpartyIban: acc.ibanOrAccount,
      counterpartyBic: acc.bic,
      chargeBearer: 'SHA',
      remittanceInfo: memo.trim() || 'SANDBOX TREASURY ALLOCATION',
    };

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, balance: Number((a.balance + amount).toFixed(2)) } : a
      ),
      transactions: [depositTx, ...prev.transactions],
    }));

    void fetch('/api/sandbox/deposit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId, amount, memo }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});
  };

  const convertCurrency = (
    fromAccountId: string,
    toAccountId: string,
    sourceAmount: number
  ): { ok: true } | { ok: false; error: string } => {
    const fromAcc = state.accounts.find((a) => a.id === fromAccountId);
    const toAcc = state.accounts.find((a) => a.id === toAccountId);
    if (!fromAcc || !toAcc || fromAccountId === toAccountId) {
      return { ok: false, error: 'Select two distinct currency accounts.' };
    }
    if (!Number.isFinite(sourceAmount) || sourceAmount <= 0) {
      return { ok: false, error: 'Enter a valid conversion amount.' };
    }
    if (sourceAmount > fromAcc.balance) {
      return { ok: false, error: 'Insufficient balance in source currency account.' };
    }

    const rate = getFxRate(fromAcc.currency, toAcc.currency);
    const convertedAmount = Number((sourceAmount * rate).toFixed(2));
    const nowIso = new Date().toISOString();
    const valueDate = nowIso.slice(0, 10);

    const debitTx: Transaction = {
      id: `tx-${Date.now()}-a`,
      reference: generateReference(),
      uetr: generateUetr(),
      timestamp: nowIso,
      valueDate,
      accountId: fromAcc.id,
      currency: fromAcc.currency,
      amount: sourceAmount,
      fee: 0,
      direction: 'FX Conversion',
      rail: 'Internal FX',
      status: 'Settled',
      counterpartyName: `${toAcc.name} (${toAcc.currency})`,
      counterpartyBank: 'SQR400 FX Desk',
      counterpartyIban: toAcc.ibanOrAccount,
      counterpartyBic: toAcc.bic,
      chargeBearer: 'SHA',
      remittanceInfo: `FX SELL ${fromAcc.currency} @ ${rate.toFixed(4)} -> ${convertedAmount.toFixed(2)} ${toAcc.currency}`,
    };

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((acc) => {
        if (acc.id === fromAcc.id)
          return { ...acc, balance: Number((acc.balance - sourceAmount).toFixed(2)) };
        if (acc.id === toAcc.id)
          return { ...acc, balance: Number((acc.balance + convertedAmount).toFixed(2)) };
        return acc;
      }),
      transactions: [debitTx, ...prev.transactions],
    }));

    void fetch('/api/sandbox/fx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromAccountId, toAccountId, amount: sourceAmount }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});

    return { ok: true };
  };

  const addBeneficiary = (ben: Omit<Beneficiary, 'id'>) => {
    const newBen: Beneficiary = {
      ...ben,
      id: `ben-${Date.now()}`,
      ibanOrAccount: ben.ibanOrAccount.toUpperCase(),
      bic: ben.bic.toUpperCase(),
    };
    setState((prev) => ({
      ...prev,
      beneficiaries: [newBen, ...prev.beneficiaries],
    }));

    void fetch('/api/sandbox/beneficiaries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ben),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});
  };

  const deleteBeneficiary = (id: string) => {
    setState((prev) => ({
      ...prev,
      beneficiaries: prev.beneficiaries.filter((b) => b.id !== id),
    }));
    void fetch(`/api/sandbox/beneficiaries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});
  };

  const toggleCardFreeze = (cardId: string) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => (c.id === cardId ? { ...c, frozen: !c.frozen } : c)),
    }));
    void fetch(`/api/sandbox/cards/${encodeURIComponent(cardId)}/toggle-freeze`, {
      method: 'POST',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});
  };

  const updateCardLimit = (cardId: string, monthlyLimit: number) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => (c.id === cardId ? { ...c, monthlyLimit } : c)),
    }));
    void fetch(`/api/sandbox/cards/${encodeURIComponent(cardId)}/limit`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthlyLimit }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});
  };

  const simulateCardSpend = (
    cardId: string,
    merchant: string,
    amount: number
  ): { ok: true } | { ok: false; error: string } => {
    const card = state.cards.find((c) => c.id === cardId);
    if (!card) return { ok: false, error: 'Card not found.' };
    if (card.frozen) return { ok: false, error: 'Card is currently frozen.' };
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Enter a valid charge amount.' };
    }
    if (card.monthlySpent + amount > card.monthlyLimit) {
      return { ok: false, error: 'Charge exceeds monthly card limit.' };
    }

    const linkedAccount = state.accounts.find((a) => a.id === card.linkedAccountId);
    if (!linkedAccount || amount > linkedAccount.balance) {
      return { ok: false, error: 'Insufficient funds in linked currency account.' };
    }

    const cardTx: Transaction = {
      id: `tx-${Date.now()}`,
      reference: generateReference(),
      uetr: generateUetr(),
      timestamp: new Date().toISOString(),
      valueDate: new Date().toISOString().slice(0, 10),
      accountId: linkedAccount.id,
      currency: card.currency,
      amount,
      fee: 0,
      direction: 'Debit',
      rail: 'Card Network',
      status: 'Settled',
      counterpartyName: merchant.trim() || 'Corporate Merchant',
      counterpartyBank: card.network,
      counterpartyIban: `CARD •••• ${card.last4}`,
      counterpartyBic: 'CARDNET',
      chargeBearer: 'SHA',
      remittanceInfo: `AUTH ${card.label.toUpperCase()}`,
    };

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((acc) =>
        acc.id === linkedAccount.id
          ? { ...acc, balance: Number((acc.balance - amount).toFixed(2)) }
          : acc
      ),
      cards: prev.cards.map((c) =>
        c.id === cardId
          ? { ...c, monthlySpent: Number((c.monthlySpent + amount).toFixed(2)) }
          : c
      ),
      transactions: [cardTx, ...prev.transactions],
    }));

    void fetch(`/api/sandbox/cards/${encodeURIComponent(cardId)}/spend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ merchant, amount }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) applyServerState(data.state);
      })
      .catch(() => {});

    return { ok: true };
  };

  const resetSandbox = () => {
    setState((prev) => ({
      ...DEFAULT_STATE,
      apiKeys: prev.apiKeys,
      gatewayConfigured: prev.gatewayConfigured,
    }));
    void fetch('/api/sandbox/reset', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) applyServerState(data);
      })
      .catch(() => {});
  };

  // ---------------------------------------------------------------------------
  // API Keys & External Bank Withdrawals / Transfers
  // ---------------------------------------------------------------------------
  const createApiKey = async (params: {
    label: string;
    environment: 'sandbox' | 'live_bridge';
    scopes: ApiKeyScope[];
  }): Promise<{ ok: true; created: CreatedApiKeyResponse } | { ok: false; error: string }> => {
    try {
      const res = await fetch('/api/sandbox/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Failed to generate API key pair.' };
      }
      if (data.state) applyServerState(data.state);
      return {
        ok: true,
        created: {
          record: data.record as ApiKeyRecord,
          secretKey: String(data.secretKey),
        },
      };
    } catch {
      return { ok: false, error: 'Network error while generating API key.' };
    }
  };

  const toggleApiKey = async (id: string, active: boolean) => {
    const res = await fetch(`/api/sandbox/keys/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) applyServerState(data.state);
    }
  };

  const revokeApiKey = async (id: string) => {
    const res = await fetch(`/api/sandbox/keys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) applyServerState(data.state);
    }
  };

  const addExternalBank = async (params: {
    holderName: string;
    bankName: string;
    country: string;
    currency: CurrencyCode;
    accountNumberOrIban: string;
    routingOrSortCode: string;
    swiftBic: string;
    rail: TransferRail;
  }): Promise<{ ok: true; externalBank: ExternalBankAccount } | { ok: false; error: string }> => {
    try {
      const res = await fetch('/api/sandbox/external-banks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Failed to link external bank account.' };
      }
      if (data.state) applyServerState(data.state);
      return { ok: true, externalBank: data.externalBank as ExternalBankAccount };
    } catch {
      return { ok: false, error: 'Network error while linking external bank.' };
    }
  };

  const deleteExternalBank = async (id: string) => {
    const res = await fetch(`/api/sandbox/external-banks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) applyServerState(data.state);
    }
  };

  const executeApiPayout = async (params: {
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
  }): Promise<{ status: number; body: ApiPayoutResponse | { ok: false; error: string } }> => {
    const url = params.endpoint === 'withdrawals' ? '/api/v1/withdrawals' : '/api/v1/transfers';
    const payload = {
      sourceAccountId: params.sourceAccountId,
      amount: params.amount,
      rail: params.rail,
      chargeBearer: params.chargeBearer,
      memo: params.memo,
      ...(params.externalBankId
        ? { externalBankId: params.externalBankId }
        : { destinationBank: params.destinationBank }),
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': params.apiKey.trim(),
        'X-API-Secret': params.apiSecret.trim(),
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as ApiPayoutResponse | { ok: false; error: string };
    await refreshState();
    return { status: res.status, body: data };
  };

  return {
    accounts: state.accounts,
    transactions: state.transactions,
    beneficiaries: state.beneficiaries,
    cards: state.cards,
    externalBanks: state.externalBanks,
    apiKeys: state.apiKeys,
    gatewayConfigured: state.gatewayConfigured,
    sendWire,
    settleTransaction,
    reverseTransaction,
    depositFunds,
    convertCurrency,
    addBeneficiary,
    deleteBeneficiary,
    toggleCardFreeze,
    updateCardLimit,
    simulateCardSpend,
    resetSandbox,
    createApiKey,
    toggleApiKey,
    revokeApiKey,
    addExternalBank,
    deleteExternalBank,
    executeApiPayout,
    refreshState,
  };
}

import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  FX_RATES_TO_USD,
  INITIAL_ACCOUNTS,
  INITIAL_BENEFICIARIES,
  INITIAL_CARDS,
  INITIAL_TRANSACTIONS,
} from './src/data/initialBankingData.ts';
import type {
  ApiKeyRecord,
  ApiKeyScope,
  BankAccount,
  Beneficiary,
  ChargeBearer,
  CurrencyCode,
  ExternalBankAccount,
  Transaction,
  TransferRail,
  VirtualCard,
} from './src/types/banking.ts';

interface StoredApiKey extends ApiKeyRecord {
  secretSalt: string;
  secretHash: string;
}

interface ServerBankingState {
  accounts: BankAccount[];
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  cards: VirtualCard[];
  externalBanks: ExternalBankAccount[];
  apiKeys: StoredApiKey[];
}

const VALID_CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'CHF'];
const VALID_RAILS: TransferRail[] = ['SWIFT MT103', 'SWIFT MT202', 'SEPA Instant', 'Fedwire ACH'];
const VALID_SCOPES: ApiKeyScope[] = [
  'accounts:read',
  'ledger:read',
  'transfers:write',
  'withdrawals:write',
];

const INITIAL_EXTERNAL_BANKS: ExternalBankAccount[] = [
  {
    id: 'ext-chase-usd',
    holderName: 'SQR400 Operating LLC',
    bankName: 'JPMorgan Chase Bank, N.A.',
    country: 'United States',
    currency: 'USD',
    accountNumberOrIban: '00048291044821',
    routingOrSortCode: '021000021',
    swiftBic: 'CHASUS33XXX',
    rail: 'Fedwire ACH',
    verified: true,
    createdAt: '2026-11-20T09:00:00Z',
  },
  {
    id: 'ext-db-eur',
    holderName: 'SQR400 Europe GmbH',
    bankName: 'Deutsche Bank AG',
    country: 'Germany',
    currency: 'EUR',
    accountNumberOrIban: 'DE89370400440532013104',
    routingOrSortCode: '37040044',
    swiftBic: 'DEUTDEFFXXX',
    rail: 'SEPA Instant',
    verified: true,
    createdAt: '2026-11-21T11:30:00Z',
  },
];

function cloneInitialData(): Omit<ServerBankingState, 'apiKeys'> {
  return {
    accounts: structuredClone(INITIAL_ACCOUNTS),
    transactions: structuredClone(INITIAL_TRANSACTIONS),
    beneficiaries: structuredClone(INITIAL_BENEFICIARIES),
    cards: structuredClone(INITIAL_CARDS),
    externalBanks: structuredClone(INITIAL_EXTERNAL_BANKS),
  };
}

const state: ServerBankingState = {
  ...cloneInitialData(),
  apiKeys: [],
};

function getRailFee(rail: TransferRail): number {
  switch (rail) {
    case 'SWIFT MT103':
      return 25.0;
    case 'SWIFT MT202':
      return 15.0;
    case 'SEPA Instant':
    case 'Fedwire ACH':
      return 0.0;
  }
}

function generateUetr(): string {
  return crypto.randomUUID();
}

function generateReference(): string {
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomInt(1000, 9999);
  return `SQR-${yy}${mm}${dd}-${rand}`;
}

function buildMt103Message(params: {
  reference: string;
  uetr: string;
  sourceAccount: BankAccount;
  amount: number;
  valueDate: string;
  counterpartyName: string;
  counterpartyIban: string;
  counterpartyBic: string;
  chargeBearer: ChargeBearer;
  remittanceInfo: string;
  rail: TransferRail;
}): string {
  const cleanDate = params.valueDate.replaceAll('-', '').slice(-6) || '261127';
  const swiftAmount = params.amount.toFixed(2).replace('.', ',');
  const cleanSourceIban = params.sourceAccount.ibanOrAccount.replaceAll(' ', '');
  const cleanTargetIban = params.counterpartyIban.replaceAll(' ', '') || 'PENDING-ACCOUNT';
  const targetBic = (params.counterpartyBic || 'BANKXXXX').toUpperCase().padEnd(11, 'X').slice(0, 11);
  const messageType = params.rail === 'SWIFT MT202' ? '202' : '103';
  const beneficiaryName = (params.counterpartyName || 'BENEFICIARY').toUpperCase().slice(0, 35);
  const remittance = (params.remittanceInfo || 'TREASURY SETTLEMENT').toUpperCase().slice(0, 70);

  return `{1:F01${params.sourceAccount.bic}0000000000}{2:I${messageType}${targetBic}N}{3:{121:${params.uetr}}}{4:
:20:${params.reference}
:23B:CRED
:32A:${cleanDate}${params.sourceAccount.currency}${swiftAmount}
:50K:/${cleanSourceIban}
SQR400 TREASURY SANDBOX OPS
${params.sourceAccount.bankLocation.toUpperCase()}
:57A:${targetBic}
:59:/${cleanTargetIban}
${beneficiaryName}
:70:${remittance}
:71A:${params.chargeBearer}
-}`;
}

function sanitizeApiKey(record: StoredApiKey): ApiKeyRecord {
  const { secretHash: _h, secretSalt: _s, ...publicRecord } = record;
  return publicRecord;
}

function hashSecret(secret: string, salt: string): Buffer {
  return crypto.scryptSync(secret, salt, 32);
}

function verifySecret(secret: string, salt: string, storedHex: string): boolean {
  const derived = hashSecret(secret, salt);
  const expected = Buffer.from(storedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function isPrivateIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::' || normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')) {
    return true;
  }
  if (normalized.startsWith('::ffff:')) {
    return isPrivateIp(normalized.slice(7));
  }
  const parts = normalized.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

async function validateExternalHttpsUrl(rawUrl: string): Promise<URL | null> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return null;
    }
    if (net.isIP(host)) {
      if (isPrivateIp(host)) return null;
      return parsed;
    }
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved.length || resolved.some((entry) => isPrivateIp(entry.address))) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function dispatchGatewayWebhook(payload: Record<string, unknown>): Promise<{
  forwarded: boolean;
  statusCode?: number;
  note: string;
}> {
  const gatewayUrl = (process.env.PAYOUT_GATEWAY_URL || '').trim();
  if (!gatewayUrl) {
    return {
      forwarded: false,
      note: 'No external payout gateway configured; executed inside SQR400 sandbox ledger.',
    };
  }

  const safeUrl = await validateExternalHttpsUrl(gatewayUrl);
  if (!safeUrl) {
    return {
      forwarded: false,
      note: 'Configured PAYOUT_GATEWAY_URL failed HTTPS/public-host security validation.',
    };
  }

  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const gatewaySecret = (process.env.PAYOUT_GATEWAY_SECRET || '').trim();
  if (gatewaySecret) {
    const signature = crypto.createHmac('sha256', gatewaySecret).update(body).digest('hex');
    headers['X-SQR400-Signature'] = `sha256=${signature}`;
  }

  try {
    const resp = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    return {
      forwarded: resp.ok,
      statusCode: resp.status,
      note: resp.ok
        ? `Forwarded signed payout event to configured gateway (${resp.status}).`
        : `External payout gateway responded with HTTP ${resp.status}.`,
    };
  } catch {
    return {
      forwarded: false,
      note: 'External payout gateway request failed or timed out; sandbox ledger entry retained.',
    };
  }
}

function getSafeStateSnapshot() {
  return {
    accounts: state.accounts,
    transactions: state.transactions,
    beneficiaries: state.beneficiaries,
    cards: state.cards,
    externalBanks: state.externalBanks,
    apiKeys: state.apiKeys.map(sanitizeApiKey),
    gatewayConfigured: Boolean((process.env.PAYOUT_GATEWAY_URL || '').trim()),
  };
}

interface AuthenticatedRequest extends Request {
  apiKeyRecord?: StoredApiKey;
}

function requireApiAuth(requiredScope: ApiKeyScope) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    let providedKey = req.header('x-api-key')?.trim() || '';
    let providedSecret = req.header('x-api-secret')?.trim() || '';

    const authHeader = req.header('authorization')?.trim() || '';
    if ((!providedKey || !providedSecret) && authHeader.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.slice(7).trim();
      const separatorIndex = token.indexOf(':');
      if (separatorIndex > 0) {
        providedKey = token.slice(0, separatorIndex).trim();
        providedSecret = token.slice(separatorIndex + 1).trim();
      }
    }

    if (!providedKey || !providedSecret) {
      res.status(401).json({
        ok: false,
        error: 'Missing API credentials. Provide X-API-Key and X-API-Secret headers (or Authorization: Bearer <apiKey>:<secretKey>).',
      });
      return;
    }

    const record = state.apiKeys.find((k) => k.apiKey === providedKey);
    if (!record || !record.active) {
      res.status(401).json({
        ok: false,
        error: 'Invalid or disabled API key.',
      });
      return;
    }

    if (!verifySecret(providedSecret, record.secretSalt, record.secretHash)) {
      res.status(401).json({
        ok: false,
        error: 'Invalid API secret key.',
      });
      return;
    }

    if (!record.scopes.includes(requiredScope)) {
      res.status(403).json({
        ok: false,
        error: `API key lacks required scope: ${requiredScope}.`,
      });
      return;
    }

    record.requestCount += 1;
    record.lastUsedAt = new Date().toISOString();
    req.apiKeyRecord = record;
    next();
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'sqr400-treasury-sandbox' });
  });

  // ---------------------------------------------------------------------------
  // Sandbox UI State & Management Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/sandbox/state', (_req, res) => {
    res.json(getSafeStateSnapshot());
  });

  app.post('/api/sandbox/reset', (_req, res) => {
    const fresh = cloneInitialData();
    state.accounts = fresh.accounts;
    state.transactions = fresh.transactions;
    state.beneficiaries = fresh.beneficiaries;
    state.cards = fresh.cards;
    state.externalBanks = fresh.externalBanks;
    res.json(getSafeStateSnapshot());
  });

  app.post('/api/sandbox/wires', (req, res) => {
    const body = req.body ?? {};
    const sourceAccountId = String(body.sourceAccountId || '');
    const counterpartyName = String(body.counterpartyName || '').trim();
    const counterpartyBank = String(body.counterpartyBank || '').trim() || 'Correspondent Bank';
    const counterpartyIban = String(body.counterpartyIban || '').trim().toUpperCase();
    const counterpartyBic = String(body.counterpartyBic || '').trim().toUpperCase() || 'CHASUS33XXX';
    const amount = Number(body.amount);
    const rail = body.rail as TransferRail;
    const valueDate = String(body.valueDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const chargeBearer = (['OUR', 'SHA', 'BEN'].includes(body.chargeBearer) ? body.chargeBearer : 'OUR') as ChargeBearer;
    const remittanceInfo = String(body.remittanceInfo || '').trim() || 'TREASURY WIRE TRANSFER';

    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ ok: false, error: 'Enter a valid transfer amount greater than zero.' });
      return;
    }
    if (!counterpartyName) {
      res.status(400).json({ ok: false, error: 'Beneficiary name is required.' });
      return;
    }
    if (!counterpartyIban) {
      res.status(400).json({ ok: false, error: 'Beneficiary IBAN or account number is required.' });
      return;
    }
    if (!VALID_RAILS.includes(rail)) {
      res.status(400).json({ ok: false, error: 'Invalid clearing rail selected.' });
      return;
    }

    const sourceAccount = state.accounts.find((a) => a.id === sourceAccountId);
    if (!sourceAccount) {
      res.status(404).json({ ok: false, error: 'Source account not found.' });
      return;
    }

    const fee = getRailFee(rail);
    const totalDebit = amount + (chargeBearer === 'OUR' ? fee : 0);
    if (totalDebit > sourceAccount.balance) {
      res.status(400).json({ ok: false, error: 'Insufficient funds in the selected source account.' });
      return;
    }

    const reference = generateReference();
    const uetr = generateUetr();
    const status = rail === 'SEPA Instant' || rail === 'Fedwire ACH' ? 'Settled' : 'Clearing';
    const mt103Payload =
      rail === 'SWIFT MT103' || rail === 'SWIFT MT202'
        ? buildMt103Message({
            reference,
            uetr,
            sourceAccount,
            amount,
            valueDate,
            counterpartyName,
            counterpartyIban,
            counterpartyBic,
            chargeBearer,
            remittanceInfo,
            rail,
          })
        : undefined;

    const newTx: Transaction = {
      id: `tx-${Date.now()}-${crypto.randomInt(100, 999)}`,
      reference,
      uetr,
      timestamp: new Date().toISOString(),
      valueDate,
      accountId: sourceAccount.id,
      currency: sourceAccount.currency,
      amount,
      fee,
      direction: 'Debit',
      rail,
      status,
      counterpartyName,
      counterpartyBank,
      counterpartyIban,
      counterpartyBic,
      chargeBearer,
      remittanceInfo,
      mt103Payload,
    };

    sourceAccount.balance = Number((sourceAccount.balance - totalDebit).toFixed(2));
    state.transactions.unshift(newTx);

    res.status(201).json({ ok: true, transaction: newTx, state: getSafeStateSnapshot() });
  });

  app.post('/api/sandbox/transactions/:id/settle', (req, res) => {
    const tx = state.transactions.find((t) => t.id === req.params.id);
    if (tx && tx.status === 'Clearing') {
      tx.status = 'Settled';
    }
    res.json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.post('/api/sandbox/transactions/:id/reverse', (req, res) => {
    const tx = state.transactions.find((t) => t.id === req.params.id);
    if (tx && tx.status === 'Clearing') {
      const refund = tx.direction === 'Debit' ? tx.amount + (tx.chargeBearer === 'OUR' ? tx.fee : 0) : 0;
      const acc = state.accounts.find((a) => a.id === tx.accountId);
      if (acc) {
        acc.balance = Number((acc.balance + refund).toFixed(2));
      }
      tx.status = 'Reversed';
    }
    res.json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.post('/api/sandbox/deposit', (req, res) => {
    const accountId = String(req.body?.accountId || '');
    const amount = Number(req.body?.amount);
    const memo = String(req.body?.memo || '').trim() || 'SANDBOX TREASURY ALLOCATION';

    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ ok: false, error: 'Enter a valid deposit amount.' });
      return;
    }
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc) {
      res.status(404).json({ ok: false, error: 'Account not found.' });
      return;
    }

    const depositTx: Transaction = {
      id: `tx-${Date.now()}-${crypto.randomInt(100, 999)}`,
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
      remittanceInfo: memo,
    };

    acc.balance = Number((acc.balance + amount).toFixed(2));
    state.transactions.unshift(depositTx);
    res.status(201).json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.post('/api/sandbox/fx', (req, res) => {
    const fromAccountId = String(req.body?.fromAccountId || '');
    const toAccountId = String(req.body?.toAccountId || '');
    const sourceAmount = Number(req.body?.amount);

    const fromAcc = state.accounts.find((a) => a.id === fromAccountId);
    const toAcc = state.accounts.find((a) => a.id === toAccountId);
    if (!fromAcc || !toAcc || fromAccountId === toAccountId) {
      res.status(400).json({ ok: false, error: 'Select two distinct currency accounts.' });
      return;
    }
    if (!Number.isFinite(sourceAmount) || sourceAmount <= 0) {
      res.status(400).json({ ok: false, error: 'Enter a valid conversion amount.' });
      return;
    }
    if (sourceAmount > fromAcc.balance) {
      res.status(400).json({ ok: false, error: 'Insufficient balance in source currency account.' });
      return;
    }

    const rate = FX_RATES_TO_USD[fromAcc.currency] / FX_RATES_TO_USD[toAcc.currency];
    const convertedAmount = Number((sourceAmount * rate).toFixed(2));
    const nowIso = new Date().toISOString();

    const fxTx: Transaction = {
      id: `tx-${Date.now()}-${crypto.randomInt(100, 999)}`,
      reference: generateReference(),
      uetr: generateUetr(),
      timestamp: nowIso,
      valueDate: nowIso.slice(0, 10),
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

    fromAcc.balance = Number((fromAcc.balance - sourceAmount).toFixed(2));
    toAcc.balance = Number((toAcc.balance + convertedAmount).toFixed(2));
    state.transactions.unshift(fxTx);
    res.status(201).json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.post('/api/sandbox/beneficiaries', (req, res) => {
    const body = req.body ?? {};
    const name = String(body.name || '').trim();
    const bankName = String(body.bankName || '').trim();
    const ibanOrAccount = String(body.ibanOrAccount || '').trim().toUpperCase();
    const bic = String(body.bic || '').trim().toUpperCase();
    const country = String(body.country || '').trim() || 'International';
    const currency = VALID_CURRENCIES.includes(body.currency) ? body.currency : 'USD';
    const defaultRail = VALID_RAILS.includes(body.defaultRail) ? body.defaultRail : 'SWIFT MT103';
    const category = String(body.category || '').trim() || 'Counterparty';

    if (!name || !bankName || !ibanOrAccount || !bic) {
      res.status(400).json({ ok: false, error: 'Complete all counterparty routing fields.' });
      return;
    }

    const newBen: Beneficiary = {
      id: `ben-${Date.now()}-${crypto.randomInt(100, 999)}`,
      name,
      bankName,
      country,
      currency,
      ibanOrAccount,
      bic,
      defaultRail,
      category,
    };

    state.beneficiaries.unshift(newBen);
    res.status(201).json({ ok: true, beneficiary: newBen, state: getSafeStateSnapshot() });
  });

  app.delete('/api/sandbox/beneficiaries/:id', (req, res) => {
    state.beneficiaries = state.beneficiaries.filter((b) => b.id !== req.params.id);
    res.json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.post('/api/sandbox/cards/:id/toggle-freeze', (req, res) => {
    const card = state.cards.find((c) => c.id === req.params.id);
    if (card) {
      card.frozen = !card.frozen;
    }
    res.json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.patch('/api/sandbox/cards/:id/limit', (req, res) => {
    const limit = Number(req.body?.monthlyLimit);
    const card = state.cards.find((c) => c.id === req.params.id);
    if (card && Number.isFinite(limit) && limit >= 1000) {
      card.monthlyLimit = limit;
    }
    res.json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.post('/api/sandbox/cards/:id/spend', (req, res) => {
    const card = state.cards.find((c) => c.id === req.params.id);
    const merchant = String(req.body?.merchant || '').trim() || 'Corporate Merchant';
    const amount = Number(req.body?.amount);

    if (!card) {
      res.status(404).json({ ok: false, error: 'Card not found.' });
      return;
    }
    if (card.frozen) {
      res.status(400).json({ ok: false, error: 'Card is currently frozen.' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ ok: false, error: 'Enter a valid charge amount.' });
      return;
    }
    if (card.monthlySpent + amount > card.monthlyLimit) {
      res.status(400).json({ ok: false, error: 'Charge exceeds monthly card limit.' });
      return;
    }

    const linkedAccount = state.accounts.find((a) => a.id === card.linkedAccountId);
    if (!linkedAccount || amount > linkedAccount.balance) {
      res.status(400).json({ ok: false, error: 'Insufficient funds in linked currency account.' });
      return;
    }

    const cardTx: Transaction = {
      id: `tx-${Date.now()}-${crypto.randomInt(100, 999)}`,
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
      counterpartyName: merchant,
      counterpartyBank: card.network,
      counterpartyIban: `CARD •••• ${card.last4}`,
      counterpartyBic: 'CARDNET',
      chargeBearer: 'SHA',
      remittanceInfo: `AUTH ${card.label.toUpperCase()}`,
    };

    linkedAccount.balance = Number((linkedAccount.balance - amount).toFixed(2));
    card.monthlySpent = Number((card.monthlySpent + amount).toFixed(2));
    state.transactions.unshift(cardTx);

    res.status(201).json({ ok: true, state: getSafeStateSnapshot() });
  });

  // ---------------------------------------------------------------------------
  // API Keys & External Real-World Bank Account Linking
  // ---------------------------------------------------------------------------
  app.post('/api/sandbox/keys', (req, res) => {
    const label = String(req.body?.label || '').trim();
    const environment = req.body?.environment === 'live_bridge' ? 'live_bridge' : 'sandbox';
    const rawScopes = Array.isArray(req.body?.scopes) ? req.body.scopes : VALID_SCOPES;
    const scopes = rawScopes.filter((s: unknown): s is ApiKeyScope =>
      typeof s === 'string' && VALID_SCOPES.includes(s as ApiKeyScope)
    );

    if (!label || label.length > 60) {
      res.status(400).json({ ok: false, error: 'Provide a descriptive key label (1–60 characters).' });
      return;
    }
    if (scopes.length === 0) {
      res.status(400).json({ ok: false, error: 'Select at least one API scope.' });
      return;
    }

    const prefix = environment === 'live_bridge' ? 'sqr_live' : 'sqr_test';
    const apiKey = `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
    const secretKey = `sqr_sec_${crypto.randomBytes(24).toString('hex')}`;
    const secretSalt = crypto.randomBytes(16).toString('hex');
    const secretHash = hashSecret(secretKey, secretSalt).toString('hex');

    const stored: StoredApiKey = {
      id: `key-${Date.now()}-${crypto.randomInt(100, 999)}`,
      label,
      environment,
      apiKey,
      secretPrefix: `sqr_sec_••••${secretKey.slice(-4)}`,
      scopes,
      active: true,
      requestCount: 0,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      secretSalt,
      secretHash,
    };

    state.apiKeys.unshift(stored);
    res.status(201).json({
      ok: true,
      record: sanitizeApiKey(stored),
      secretKey,
      state: getSafeStateSnapshot(),
    });
  });

  app.patch('/api/sandbox/keys/:id', (req, res) => {
    const record = state.apiKeys.find((k) => k.id === req.params.id);
    if (!record) {
      res.status(404).json({ ok: false, error: 'API key not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') {
      record.active = req.body.active;
    }
    res.json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.delete('/api/sandbox/keys/:id', (req, res) => {
    state.apiKeys = state.apiKeys.filter((k) => k.id !== req.params.id);
    res.json({ ok: true, state: getSafeStateSnapshot() });
  });

  app.post('/api/sandbox/external-banks', (req, res) => {
    const body = req.body ?? {};
    const holderName = String(body.holderName || '').trim();
    const bankName = String(body.bankName || '').trim();
    const country = String(body.country || '').trim() || 'United States';
    const currency = VALID_CURRENCIES.includes(body.currency) ? body.currency : 'USD';
    const accountNumberOrIban = String(body.accountNumberOrIban || '').replaceAll(/\s+/g, '').toUpperCase();
    const routingOrSortCode = String(body.routingOrSortCode || '').trim().toUpperCase();
    const swiftBic = String(body.swiftBic || '').trim().toUpperCase() || 'CHASUS33XXX';
    const rail = VALID_RAILS.includes(body.rail) ? body.rail : 'Fedwire ACH';

    if (!holderName || !bankName || accountNumberOrIban.length < 6 || !routingOrSortCode) {
      res.status(400).json({
        ok: false,
        error: 'Provide account holder name, bank name, routing/sort code, and valid account number or IBAN.',
      });
      return;
    }

    const newExtBank: ExternalBankAccount = {
      id: `ext-${Date.now()}-${crypto.randomInt(100, 999)}`,
      holderName,
      bankName,
      country,
      currency,
      accountNumberOrIban,
      routingOrSortCode,
      swiftBic,
      rail,
      verified: true,
      createdAt: new Date().toISOString(),
    };

    state.externalBanks.unshift(newExtBank);
    res.status(201).json({ ok: true, externalBank: newExtBank, state: getSafeStateSnapshot() });
  });

  app.delete('/api/sandbox/external-banks/:id', (req, res) => {
    state.externalBanks = state.externalBanks.filter((b) => b.id !== req.params.id);
    res.json({ ok: true, state: getSafeStateSnapshot() });
  });

  // ---------------------------------------------------------------------------
  // Authenticated REST Banking API (/api/v1/*)
  // ---------------------------------------------------------------------------
  app.get('/api/v1/accounts', requireApiAuth('accounts:read'), (_req, res) => {
    res.json({ ok: true, accounts: state.accounts });
  });

  app.get('/api/v1/transactions', requireApiAuth('ledger:read'), (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    res.json({ ok: true, transactions: state.transactions.slice(0, limit) });
  });

  async function handleAuthenticatedPayout(
    kind: 'withdrawal' | 'transfer',
    req: AuthenticatedRequest,
    res: Response
  ) {
    const body = req.body ?? {};
    const sourceAccountId = String(body.sourceAccountId || '');
    const sourceCurrency = VALID_CURRENCIES.includes(body.currency) ? (body.currency as CurrencyCode) : undefined;
    const sourceAccount =
      state.accounts.find((a) => a.id === sourceAccountId) ||
      (sourceCurrency ? state.accounts.find((a) => a.currency === sourceCurrency) : undefined);

    if (!sourceAccount) {
      res.status(404).json({ ok: false, error: 'Source sandbox account not found.' });
      return;
    }

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ ok: false, error: 'Amount must be a finite number greater than 0.' });
      return;
    }

    let destinationHolder = '';
    let destinationBankName = '';
    let destinationAccountOrIban = '';
    let destinationBic = '';
    let destinationRouting = '';
    let rail: TransferRail = kind === 'withdrawal' ? 'Fedwire ACH' : 'SWIFT MT103';

    if (body.externalBankId) {
      const linked = state.externalBanks.find((b) => b.id === String(body.externalBankId));
      if (!linked) {
        res.status(404).json({ ok: false, error: 'Linked external bank account not found.' });
        return;
      }
      destinationHolder = linked.holderName;
      destinationBankName = linked.bankName;
      destinationAccountOrIban = linked.accountNumberOrIban;
      destinationBic = linked.swiftBic;
      destinationRouting = linked.routingOrSortCode;
      rail = VALID_RAILS.includes(body.rail) ? body.rail : linked.rail;
    } else if (body.destinationBank && typeof body.destinationBank === 'object') {
      const dest = body.destinationBank as Record<string, unknown>;
      destinationHolder = String(dest.holderName || '').trim();
      destinationBankName = String(dest.bankName || '').trim() || 'External Receiving Bank';
      destinationAccountOrIban = String(dest.accountNumberOrIban || '').replaceAll(/\s+/g, '').toUpperCase();
      destinationRouting = String(dest.routingOrSortCode || '').trim().toUpperCase();
      destinationBic = String(dest.swiftBic || '').trim().toUpperCase() || 'CHASUS33XXX';
      if (VALID_RAILS.includes(body.rail)) {
        rail = body.rail;
      } else if (VALID_RAILS.includes(dest.rail as TransferRail)) {
        rail = dest.rail as TransferRail;
      }
    }

    if (!destinationHolder || destinationAccountOrIban.length < 6) {
      res.status(400).json({
        ok: false,
        error: 'Provide an externalBankId or destinationBank { holderName, bankName, accountNumberOrIban, routingOrSortCode, swiftBic }.',
      });
      return;
    }

    const chargeBearer: ChargeBearer = ['OUR', 'SHA', 'BEN'].includes(body.chargeBearer) ? body.chargeBearer : 'OUR';
    const fee = getRailFee(rail);
    const totalDebit = amount + (chargeBearer === 'OUR' ? fee : 0);

    if (totalDebit > sourceAccount.balance) {
      res.status(400).json({
        ok: false,
        error: `Insufficient funds in ${sourceAccount.currency} sandbox vault (available: ${sourceAccount.balance.toFixed(2)}).`,
      });
      return;
    }

    const reference = generateReference();
    const uetr = generateUetr();
    const valueDate = new Date().toISOString().slice(0, 10);
    const memo = String(body.memo || body.remittanceInfo || '').trim() ||
      (kind === 'withdrawal' ? 'API EXTERNAL BANK WITHDRAWAL' : 'API EXTERNAL BANK TRANSFER');

    const mt103Payload =
      rail === 'SWIFT MT103' || rail === 'SWIFT MT202'
        ? buildMt103Message({
            reference,
            uetr,
            sourceAccount,
            amount,
            valueDate,
            counterpartyName: destinationHolder,
            counterpartyIban: destinationAccountOrIban,
            counterpartyBic: destinationBic,
            chargeBearer,
            remittanceInfo: memo,
            rail,
          })
        : undefined;

    const tx: Transaction = {
      id: `tx-${Date.now()}-${crypto.randomInt(100, 999)}`,
      reference,
      uetr,
      timestamp: new Date().toISOString(),
      valueDate,
      accountId: sourceAccount.id,
      currency: sourceAccount.currency,
      amount,
      fee,
      direction: 'Debit',
      rail: kind === 'withdrawal' ? 'External Withdrawal' : 'API Bank Transfer',
      status: rail === 'SEPA Instant' || rail === 'Fedwire ACH' ? 'Settled' : 'Clearing',
      counterpartyName: destinationHolder,
      counterpartyBank: destinationBankName,
      counterpartyIban: destinationAccountOrIban,
      counterpartyBic: destinationBic || destinationRouting || 'EXTBANK',
      chargeBearer,
      remittanceInfo: `${memo}${destinationRouting ? ` · RTG ${destinationRouting}` : ''}`,
      mt103Payload,
    };

    sourceAccount.balance = Number((sourceAccount.balance - totalDebit).toFixed(2));
    state.transactions.unshift(tx);

    const gatewayDispatch = await dispatchGatewayWebhook({
      event: kind === 'withdrawal' ? 'sandbox.withdrawal.created' : 'sandbox.transfer.created',
      reference: tx.reference,
      uetr: tx.uetr,
      apiKeyId: req.apiKeyRecord?.id,
      sourceCurrency: sourceAccount.currency,
      amount,
      fee,
      rail,
      destinationBank: {
        holderName: destinationHolder,
        bankName: destinationBankName,
        accountNumberOrIban: destinationAccountOrIban,
        routingOrSortCode: destinationRouting,
        swiftBic: destinationBic,
      },
      createdAt: tx.timestamp,
    });

    res.status(201).json({
      ok: true,
      mode: gatewayDispatch.forwarded ? 'gateway_forwarded' : 'sandbox_simulation',
      transaction: tx,
      updatedBalance: sourceAccount.balance,
      gatewayDispatch,
    });
  }

  app.post('/api/v1/withdrawals', requireApiAuth('withdrawals:write'), (req: AuthenticatedRequest, res) => {
    void handleAuthenticatedPayout('withdrawal', req, res);
  });

  app.post('/api/v1/transfers', requireApiAuth('transfers:write'), (req: AuthenticatedRequest, res) => {
    void handleAuthenticatedPayout('transfer', req, res);
  });

  // ---------------------------------------------------------------------------
  // Vite Dev Middleware or Static Dist Serving
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SQR400 Treasury Sandbox server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();

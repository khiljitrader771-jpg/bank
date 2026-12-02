export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CHF';

export type TransferRail = 'SWIFT MT103' | 'SWIFT MT202' | 'SEPA Instant' | 'Fedwire ACH';

export type TransactionStatus = 'Settled' | 'Clearing' | 'Reversed';

export type TransactionDirection = 'Debit' | 'Credit' | 'FX Conversion';

export type ChargeBearer = 'SHA' | 'OUR' | 'BEN';

export type NavSection =
  | 'overview'
  | 'wire'
  | 'accounts'
  | 'ledger'
  | 'beneficiaries'
  | 'cards'
  | 'developer';

export type ApiKeyScope =
  | 'accounts:read'
  | 'ledger:read'
  | 'transfers:write'
  | 'withdrawals:write';

export interface BankAccount {
  id: string;
  currency: CurrencyCode;
  name: string;
  balance: number;
  ibanOrAccount: string;
  routingCode: string;
  bic: string;
  bankName: string;
  bankLocation: string;
  dailyLimit: number;
}

export interface Beneficiary {
  id: string;
  name: string;
  bankName: string;
  country: string;
  currency: CurrencyCode;
  ibanOrAccount: string;
  bic: string;
  defaultRail: TransferRail;
  category: string;
}

export interface Transaction {
  id: string;
  reference: string;
  uetr: string;
  timestamp: string;
  valueDate: string;
  accountId: string;
  currency: CurrencyCode;
  amount: number;
  fee: number;
  direction: TransactionDirection;
  rail:
    | TransferRail
    | 'Internal FX'
    | 'Card Network'
    | 'Sandbox Deposit'
    | 'External Withdrawal'
    | 'API Bank Transfer';
  status: TransactionStatus;
  counterpartyName: string;
  counterpartyBank: string;
  counterpartyIban: string;
  counterpartyBic: string;
  chargeBearer: ChargeBearer;
  remittanceInfo: string;
  mt103Payload?: string;
}

export interface VirtualCard {
  id: string;
  label: string;
  holderName: string;
  last4: string;
  maskedPan: string;
  fullPan: string;
  expiry: string;
  cvv: string;
  currency: CurrencyCode;
  linkedAccountId: string;
  monthlyLimit: number;
  monthlySpent: number;
  frozen: boolean;
  network: 'Visa Corporate' | 'Mastercard Commercial';
}

export interface WireDraft {
  sourceAccountId: string;
  beneficiaryId: string;
  counterpartyName: string;
  counterpartyBank: string;
  counterpartyIban: string;
  counterpartyBic: string;
  amount: string;
  rail: TransferRail;
  valueDate: string;
  chargeBearer: ChargeBearer;
  remittanceInfo: string;
}

export interface ApiKeyRecord {
  id: string;
  label: string;
  environment: 'sandbox' | 'live_bridge';
  apiKey: string;
  secretPrefix: string;
  scopes: ApiKeyScope[];
  active: boolean;
  requestCount: number;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface CreatedApiKeyResponse {
  record: ApiKeyRecord;
  secretKey: string;
}

export interface ExternalBankAccount {
  id: string;
  holderName: string;
  bankName: string;
  country: string;
  currency: CurrencyCode;
  accountNumberOrIban: string;
  routingOrSortCode: string;
  swiftBic: string;
  rail: TransferRail;
  verified: boolean;
  createdAt: string;
}

export interface ApiPayoutResponse {
  ok: boolean;
  mode: 'sandbox_simulation' | 'gateway_forwarded';
  transaction: Transaction;
  updatedBalance: number;
  gatewayDispatch?: {
    forwarded: boolean;
    statusCode?: number;
    note: string;
  };
}


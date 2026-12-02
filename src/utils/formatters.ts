import { CURRENCY_META, FX_RATES_TO_USD } from '../data/initialBankingData';
import { BankAccount, ChargeBearer, CurrencyCode, Transaction, TransferRail } from '../types/banking';

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));

  const prefix = amount < 0 ? '-' : '';
  if (currency === 'CHF') {
    return `${prefix}CHF ${formatted}`;
  }
  return `${prefix}${CURRENCY_META[currency].symbol}${formatted}`;
}

export function formatUsdEquivalent(amount: number, currency: CurrencyCode): number {
  return amount * FX_RATES_TO_USD[currency];
}

export function getFxRate(from: CurrencyCode, to: CurrencyCode): number {
  if (from === to) return 1;
  return FX_RATES_TO_USD[from] / FX_RATES_TO_USD[to];
}

export function getRailFee(rail: TransferRail): number {
  switch (rail) {
    case 'SWIFT MT103':
      return 25.0;
    case 'SWIFT MT202':
      return 15.0;
    case 'SEPA Instant':
      return 0.0;
    case 'Fedwire ACH':
      return 0.0;
  }
}

export function generateUetr(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function generateReference(): string {
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SQR-${yy}${mm}${dd}-${rand}`;
}

export function buildMt103Message(params: {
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

export function formatShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function exportTransactionsCsv(transactions: Transaction[]): void {
  const headers = [
    'Reference',
    'UETR',
    'Date',
    'Direction',
    'Rail',
    'Status',
    'Currency',
    'Amount',
    'Fee',
    'Counterparty',
    'Counterparty BIC',
    'Counterparty IBAN/Account',
    'Remittance Info',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replaceAll('"', '""')}"`;
    }
    return str;
  };

  const rows = transactions.map((tx) => [
    tx.reference,
    tx.uetr,
    tx.timestamp,
    tx.direction,
    tx.rail,
    tx.status,
    tx.currency,
    tx.amount.toFixed(2),
    tx.fee.toFixed(2),
    tx.counterpartyName,
    tx.counterpartyBic,
    tx.counterpartyIban,
    tx.remittanceInfo,
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sqr400-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

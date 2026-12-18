const SPECIAL_CURRENCY_DECIMALS: Record<string, number> = {
  BIF: 0,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  ISK: 0,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  PYG: 0,
  RWF: 0,
  UGX: 0,
  UYI: 0,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
  BHD: 3,
  IQD: 3,
  JOD: 3,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  TND: 3,
};

const DECIMAL_PATTERN = /^([+-]?)(\d+)(?:\.(\d+))?$/;
const TYPOGRAPHIC_MINUS = '\u2212';

export interface MoneyAmount {
  /** Exact scaled integer value in units of 10^-scale. Negative for debits / negative balances. */
  readonly minorUnits: bigint;
  /** Number of decimal places represented by `minorUnits` (0..5+). */
  readonly scale: number;
  /** ISO 4217 3-letter currency code (uppercase, e.g. 'EUR', 'USD'). */
  readonly currency: string;
  /** Original trimmed unsigned/raw decimal string from XML or canonical representation. */
  readonly raw: string;
}

export interface FormatMoneyOptions {
  /** 'always' prefixes '+' on positives and minus on negatives; 'negative-only' omits '+'; 'never' prints unsigned. */
  showSign?: 'always' | 'negative-only' | 'never';
  /** 'typographic' uses U+2212 '−'; 'ascii' uses '-' (for clipboard copying / exports). */
  minusSign?: 'typographic' | 'ascii';
  /** Append currency code after a space (e.g. '1.234,56 EUR'). Default true. */
  showCurrency?: boolean;
}

export class CurrencyMismatchError extends Error {
  constructor(expected: string, actual: string) {
    super(`Currency mismatch: cannot combine ${expected} and ${actual}`);
    this.name = 'CurrencyMismatchError';
  }
}

export function getCurrencyDecimals(currency: string): number {
  const code = currency.trim().toUpperCase();
  return SPECIAL_CURRENCY_DECIMALS[code] ?? 2;
}

function pow10(exp: number): bigint {
  return 10n ** BigInt(exp);
}

function rescaleUp(value: bigint, fromScale: number, toScale: number): bigint {
  return toScale > fromScale ? value * pow10(toScale - fromScale) : value;
}

function normalizeScale(a: MoneyAmount, b: MoneyAmount): [bigint, bigint, number] {
  if (a.currency !== b.currency) {
    throw new CurrencyMismatchError(a.currency, b.currency);
  }
  const scale = Math.max(a.scale, b.scale);
  return [rescaleUp(a.minorUnits, a.scale, scale), rescaleUp(b.minorUnits, b.scale, scale), scale];
}

export function moneyToCanonicalDecimal(minorUnits: bigint, scale: number): string {
  const negative = minorUnits < 0n;
  const abs = negative ? -minorUnits : minorUnits;
  if (scale === 0) {
    return `${negative ? '-' : ''}${abs.toString()}`;
  }
  const factor = pow10(scale);
  const whole = abs / factor;
  const frac = (abs % factor).toString().padStart(scale, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

/**
 * Parses an exact ISO 20022 decimal string into a `MoneyAmount`.
 * `sign` multiplies the parsed value (`1` for CRDT, `-1` for DBIT).
 */
export function parseMoney(rawInput: string, currency: string, sign: 1 | -1 = 1): MoneyAmount {
  const trimmed = rawInput.trim();
  const normalizedCurrency = currency.trim().toUpperCase() || 'XXX';
  const match = DECIMAL_PATTERN.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid monetary amount "${rawInput}"`);
  }

  const explicitSign = match[1] === '-' ? -1n : 1n;
  const wholePart = match[2] ?? '0';
  const fracPart = match[3] ?? '';
  const defaultDecimals = getCurrencyDecimals(normalizedCurrency);
  const scale = Math.max(defaultDecimals, fracPart.length);
  const paddedFrac = fracPart.padEnd(scale, '0');
  const unsignedUnits = BigInt(wholePart + paddedFrac);
  const combinedSign = explicitSign * BigInt(sign);
  const minorUnits = unsignedUnits === 0n ? 0n : unsignedUnits * combinedSign;

  return Object.freeze({
    minorUnits,
    scale,
    currency: normalizedCurrency,
    raw: trimmed,
  });
}

export function zeroMoney(currency: string): MoneyAmount {
  const normalizedCurrency = currency.trim().toUpperCase() || 'XXX';
  const scale = getCurrencyDecimals(normalizedCurrency);
  return Object.freeze({
    minorUnits: 0n,
    scale,
    currency: normalizedCurrency,
    raw: moneyToCanonicalDecimal(0n, scale),
  });
}

export function addMoney(a: MoneyAmount, b: MoneyAmount): MoneyAmount {
  const [aUnits, bUnits, scale] = normalizeScale(a, b);
  const sum = aUnits + bUnits;
  return Object.freeze({
    minorUnits: sum,
    scale,
    currency: a.currency,
    raw: moneyToCanonicalDecimal(sum, scale),
  });
}

export function subtractMoney(a: MoneyAmount, b: MoneyAmount): MoneyAmount {
  const [aUnits, bUnits, scale] = normalizeScale(a, b);
  const diff = aUnits - bUnits;
  return Object.freeze({
    minorUnits: diff,
    scale,
    currency: a.currency,
    raw: moneyToCanonicalDecimal(diff, scale),
  });
}

export function sumMoney(amounts: readonly MoneyAmount[], currency: string): MoneyAmount {
  let acc = zeroMoney(currency);
  for (const amount of amounts) {
    acc = addMoney(acc, amount);
  }
  return acc;
}

export function negateMoney(amount: MoneyAmount): MoneyAmount {
  const negated = amount.minorUnits === 0n ? 0n : -amount.minorUnits;
  return Object.freeze({
    minorUnits: negated,
    scale: amount.scale,
    currency: amount.currency,
    raw: moneyToCanonicalDecimal(negated, amount.scale),
  });
}

export function absMoney(amount: MoneyAmount): MoneyAmount {
  if (amount.minorUnits >= 0n) {
    return amount;
  }
  return negateMoney(amount);
}

export function compareMoney(a: MoneyAmount, b: MoneyAmount): -1 | 0 | 1 {
  const [aUnits, bUnits] = normalizeScale(a, b);
  if (aUnits < bUnits) return -1;
  if (aUnits > bUnits) return 1;
  return 0;
}

export function isZeroMoney(amount: MoneyAmount): boolean {
  return amount.minorUnits === 0n;
}

/**
 * Converts exact MoneyAmount to a JavaScript number ONLY for charting or
 * numeric filter ranges. Never use for totals or reconciliation.
 */
export function moneyToNumber(amount: MoneyAmount): number {
  return Number(moneyToCanonicalDecimal(amount.minorUnits, amount.scale));
}

function groupThousandsEu(integerDigits: string): string {
  let out = '';
  const len = integerDigits.length;
  for (let i = 0; i < len; i += 1) {
    if (i > 0 && (len - i) % 3 === 0) {
      out += '.';
    }
    out += integerDigits[i];
  }
  return out;
}

/**
 * Formats an exact MoneyAmount using fixed European separators (`1.234,56`)
 * per ADR-0004, preserving non-zero extra fractional precision up to 5 digits.
 */
export function formatMoneyEu(amount: MoneyAmount, options: FormatMoneyOptions = {}): string {
  const { showSign = 'negative-only', minusSign = 'typographic', showCurrency = true } = options;

  const isNegative = amount.minorUnits < 0n;
  const isPositive = amount.minorUnits > 0n;
  const abs = isNegative ? -amount.minorUnits : amount.minorUnits;

  const defaultDecimals = getCurrencyDecimals(amount.currency);
  const factor = amount.scale > 0 ? pow10(amount.scale) : 1n;
  const whole = abs / factor;
  let fracStr = amount.scale > 0 ? (abs % factor).toString().padStart(amount.scale, '0') : '';

  // Trim trailing zeros beyond the currency's standard decimal places while keeping non-zero precision
  while (fracStr.length > defaultDecimals && fracStr.endsWith('0')) {
    fracStr = fracStr.slice(0, -1);
  }

  const wholeGrouped = groupThousandsEu(whole.toString());
  const formattedNumber = fracStr.length > 0 ? `${wholeGrouped},${fracStr}` : wholeGrouped;

  let signPrefix = '';
  if (showSign !== 'never') {
    if (isNegative) {
      signPrefix = minusSign === 'ascii' ? '-' : TYPOGRAPHIC_MINUS;
    } else if (isPositive && showSign === 'always') {
      signPrefix = '+';
    }
  }

  return showCurrency
    ? `${signPrefix}${formattedNumber} ${amount.currency}`
    : `${signPrefix}${formattedNumber}`;
}

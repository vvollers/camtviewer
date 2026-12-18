import type { CamtBankTransactionCode } from './types';

const FULL_CODE_LABELS: Record<string, string> = {
  'PMNT/RCDT/ESCT': 'SEPA Credit Transfer',
  'PMNT/ICDT/ESCT': 'SEPA Credit Transfer',
  'PMNT/RCDT/INST': 'SEPA Instant Credit',
  'PMNT/ICDT/INST': 'SEPA Instant Credit',
  'PMNT/RCDT/DMCT': 'Domestic Credit Transfer',
  'PMNT/ICDT/DMCT': 'Domestic Credit Transfer',
  'PMNT/RCDT/XBCT': 'Cross-Border Credit Transfer',
  'PMNT/ICDT/XBCT': 'Cross-Border Credit Transfer',
  'PMNT/ICDT/SALA': 'Salary Payment',
  'PMNT/RCDT/SALA': 'Salary Credit',
  'PMNT/ICDT/STDO': 'Standing Order',
  'PMNT/RCDT/STDO': 'Standing Order',
  'PMNT/RCDT/RRTN': 'Return / Reversal',
  'PMNT/ICDT/RRTN': 'Return / Reversal',
  'PMNT/RCDT/CAJT': 'Credit Adjustment',
  'PMNT/ICDT/DAJT': 'Debit Adjustment',
  'PMNT/IDDT/ESDD': 'SEPA Direct Debit',
  'PMNT/RDDT/ESDD': 'Direct Debit Collection',
  'PMNT/IDDT/PMDD': 'Direct Debit Payment',
  'PMNT/RDDT/PMDD': 'Direct Debit Collection',
  'PMNT/IDDT/UPDD': 'Unpaid Direct Debit',
  'PMNT/RDDT/UPDD': 'Direct Debit Return',
  'PMNT/IDDT/BBDD': 'SEPA B2B Direct Debit',
  'PMNT/RDDT/BBDD': 'SEPA B2B Direct Debit',
  'PMNT/CCRD/POSD': 'Card POS Debit',
  'PMNT/CCRD/POSC': 'Card POS Refund',
  'PMNT/CCRD/CWDL': 'ATM Cash Withdrawal',
  'PMNT/CCRD/CDPT': 'Cash Deposit',
  'PMNT/MCRD/POSD': 'Merchant Card Settlement',
  'PMNT/MCRD/POSC': 'Merchant Card Credit',
  'PMNT/CNTR/CDPT': 'Cash Deposit',
  'PMNT/CNTR/CWDL': 'Cash Withdrawal',
  'PMNT/ICHQ/CCHQ': 'Cheque Payment',
  'PMNT/RCHQ/CCHQ': 'Cheque Deposit',
  'ACMT/MDOP/FEES': 'Bank Fees',
  'ACMT/MDOP/CHRG': 'Account Charges',
  'ACMT/MDOP/INTR': 'Interest',
  'ACMT/INTR/INTE': 'Interest',
  'ACMT/MCOP/OTHR': 'Account Operation',
  'CAMT/ACCB/ZABA': 'Zero-Balance Sweep',
  'CAMT/ACCB/SWPT': 'Cash Sweep',
  'FORX/SPOT/OTHR': 'FX Spot Settlement',
  'FORX/FWRD/OTHR': 'FX Forward Settlement',
  'LDAS/FTLN/INTR': 'Loan Interest',
  'LDAS/FTLN/PRPL': 'Loan Principal',
  'SECU/SETT/OTHR': 'Securities Settlement',
  'XTND/NTAV/NTAV': 'Unclassified Transaction',
};

const FAMILY_LABELS: Record<string, string> = {
  'PMNT/RCDT': 'Received Credit Transfer',
  'PMNT/ICDT': 'Issued Credit Transfer',
  'PMNT/RDDT': 'Received Direct Debit',
  'PMNT/IDDT': 'Issued Direct Debit',
  'PMNT/CCRD': 'Card Transaction',
  'PMNT/MCRD': 'Merchant Card Transaction',
  'PMNT/CNTR': 'Cash Transaction',
  'PMNT/ICHQ': 'Issued Cheque',
  'PMNT/RCHQ': 'Received Cheque',
  'ACMT/MDOP': 'Account Management',
  'ACMT/INTR': 'Account Interest',
  'CAMT/ACCB': 'Cash Management',
  'FORX/SPOT': 'Foreign Exchange',
};

const DOMAIN_LABELS: Record<string, string> = {
  PMNT: 'Payment',
  ACMT: 'Account Management',
  CAMT: 'Cash Management',
  FORX: 'Foreign Exchange',
  LDAS: 'Loans & Deposits',
  SECU: 'Securities',
  TRAD: 'Trade Services',
  XTND: 'Other Transaction',
};

export function resolveBankTransactionCode(input: {
  domain?: string;
  family?: string;
  subFamily?: string;
  proprietaryCode?: string;
  proprietaryIssuer?: string;
}): CamtBankTransactionCode {
  const domain = input.domain?.trim() || undefined;
  const family = input.family?.trim() || undefined;
  const subFamily = input.subFamily?.trim() || undefined;
  const proprietaryCode = input.proprietaryCode?.trim() || undefined;
  const proprietaryIssuer = input.proprietaryIssuer?.trim() || undefined;

  const isoParts = [domain, family, subFamily].filter((p): p is string => Boolean(p));
  const isoCode = isoParts.length > 0 ? isoParts.join('/') : undefined;

  let label = 'Other Transaction';
  if (domain && family && subFamily && FULL_CODE_LABELS[`${domain}/${family}/${subFamily}`]) {
    label = FULL_CODE_LABELS[`${domain}/${family}/${subFamily}`]!;
  } else if (domain && family && FAMILY_LABELS[`${domain}/${family}`]) {
    label = FAMILY_LABELS[`${domain}/${family}`]!;
  } else if (domain && DOMAIN_LABELS[domain]) {
    label = DOMAIN_LABELS[domain]!;
  } else if (proprietaryCode) {
    label = proprietaryIssuer ? `${proprietaryIssuer}: ${proprietaryCode}` : proprietaryCode;
  }

  return Object.freeze({
    domain,
    family,
    subFamily,
    proprietaryCode,
    proprietaryIssuer,
    isoCode,
    label,
  });
}

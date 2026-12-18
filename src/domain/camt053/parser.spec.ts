import { describe, expect, it } from 'vitest';
import { formatMoneyEu } from './money';
import { CamtParseError, parseCamt053Buffer, parseCamt053Xml } from './parser';

import v02Basic from '../../../tests/fixtures/camt053/camt053-v02-basic.xml?raw';
import v08Modern from '../../../tests/fixtures/camt053/camt053-v08-modern.xml?raw';
import v08Batch from '../../../tests/fixtures/camt053/camt053-v08-batch.xml?raw';
import v02MultiMismatch from '../../../tests/fixtures/camt053/camt053-v02-multi-stmt-mismatch.xml?raw';
import v08MultiYear from '../../../tests/fixtures/camt053/camt053-v08-multi-year.xml?raw';

describe('parseCamt053Xml & reconciliation', () => {
  it('parses camt.053.001.02 basic fixture with v02 BIC, AmtDtls, Strd ref, and exact reconciliation', () => {
    const doc = parseCamt053Xml(v02Basic, 'camt053-v02-basic.xml');
    expect(doc.schemaVersion).toBe('camt.053.001.02');
    expect(doc.warnings).toHaveLength(0);
    expect(doc.statements).toHaveLength(1);

    const stmt = doc.statements[0]!;
    expect(stmt.account.iban).toBe('NL91ABNA0417164300');
    expect(stmt.account.bic).toBe('ABNANL2A');
    expect(stmt.reconciliation.status).toBe('matched');
    expect(formatMoneyEu(stmt.reconciliation.openingBalance!.amount)).toBe('1.000,00 EUR');
    expect(formatMoneyEu(stmt.reconciliation.closingBalance!.amount)).toBe('1.205,25 EUR');
    expect(stmt.reconciliation.summaryMismatches).toEqual([]);

    const [credit, debit] = stmt.entries;
    expect(credit?.counterparty?.name).toBe('Northwind Trading BV');
    expect(credit?.counterparty?.bic).toBe('INGBNL2A');
    expect(credit?.structuredRef).toBe('RF18539007547034');
    expect(credit?.rawXml).toContain('<NtryRef>NTRY-0001</NtryRef>');

    expect(debit?.counterparty?.name).toBe('Example Cloud GmbH');
    expect(debit?.primaryRemittance).toBe(
      'Monthly infrastructure hosting · Account ID: ACME-EU-01',
    );
  });

  it('parses camt.053.001.08 modern fixture with Pty wrappers, UETR, RvslInd, PDNG, and CLAV', () => {
    const doc = parseCamt053Xml(v08Modern, 'camt053-v08-modern.xml');
    expect(doc.schemaVersion).toBe('camt.053.001.08');

    const stmt = doc.statements[0]!;
    expect(stmt.account.bic).toBe('COBADEFFXXX');
    expect(stmt.periodDerived).toBe(true);
    expect(stmt.reconciliation.status).toBe('matched');
    expect(stmt.reconciliation.bookedCount).toBe(3);
    expect(stmt.reconciliation.pendingCount).toBe(1);
    expect(formatMoneyEu(stmt.reconciliation.availableBalance!.amount)).toBe('4.687,50 EUR');

    expect(stmt.entries[0]?.uetr).toBe('97ed4827-7b6f-4491-a06f-b548d5a7512d');
    expect(stmt.entries[1]?.isReversal).toBe(true);
    expect(stmt.entries[2]?.txDetails).toHaveLength(0);
    expect(stmt.entries[2]?.primaryRemittance).toBe('Monthly account maintenance fee');
    expect(stmt.entries[3]?.status).toBe('PDNG');
  });

  it('parses camt.053.001.08 batch fixture without double-counting child TxDtls', () => {
    const doc = parseCamt053Xml(v08Batch, 'camt053-v08-batch.xml');
    const stmt = doc.statements[0]!;
    expect(stmt.reconciliation.status).toBe('matched');
    expect(formatMoneyEu(stmt.reconciliation.bookedDebitTotal)).toBe('8.450,00 EUR');

    const batchEntry = stmt.entries[0]!;
    expect(batchEntry.batch?.msgId).toBe('PAYROLL-2026-12');
    expect(batchEntry.batch?.numberOfTxs).toBe(3);
    expect(batchEntry.txDetails).toHaveLength(3);
    expect(batchEntry.counterparty).toBeUndefined();
    expect(batchEntry.txDetails[0]?.counterparty?.name).toBe('Alex Example');
    expect(batchEntry.searchText).toContain('alex example');
  });

  it('parses multi-statement mismatch fixture with PRCD opening balance and -10,00 EUR delta', () => {
    const doc = parseCamt053Xml(v02MultiMismatch, 'multi.xml');
    expect(doc.statements).toHaveLength(2);

    const usdStmt = doc.statements[0]!;
    expect(usdStmt.currency).toBe('USD');
    expect(usdStmt.account.otherId).toBe('USD-OPERATING-9001');
    expect(usdStmt.reconciliation.openingBalance?.code).toBe('PRCD');
    expect(usdStmt.reconciliation.status).toBe('matched');

    const eurStmt = doc.statements[1]!;
    expect(eurStmt.reconciliation.status).toBe('mismatch');
    expect(formatMoneyEu(eurStmt.reconciliation.delta!, { showSign: 'always' })).toBe(
      '\u221210,00 EUR',
    );
  });

  it('parses multi-year fixture with years 2026/2025/2024, German DK tags, and ABN AMRO tags', () => {
    const doc = parseCamt053Xml(v08MultiYear, 'camt053-v08-multi-year.xml');
    const stmt = doc.statements[0]!;
    expect(stmt.years).toEqual(['2026', '2025', '2024']);
    expect(stmt.reconciliation.status).toBe('matched');
    expect(formatMoneyEu(stmt.reconciliation.closingBalance!.amount)).toBe('28.802,75 EUR');

    const dkEntry = stmt.entries.find((e) => e.entryRef === 'NTRY-0003')!;
    expect(dkEntry.parsedTags.dialect).toBe('dk-sepa');
    expect(dkEntry.primaryRemittance).toBe('Monthly infrastructure hosting · ACME-EU-01');

    const abnEntry = stmt.entries.find((e) => e.entryRef === 'NTRY-2024-01')!;
    expect(abnEntry.parsedTags.dialect).toBe('abn-amro');
    expect(abnEntry.counterparty?.name).toBe('Demo Partner BV');
    expect(abnEntry.counterparty?.iban).toBe('NL20INGB0001234567');
    expect(abnEntry.primaryRemittance).toBe('Year-end advisory invoice 2024-99');
  });

  it('decodes ISO-8859-1 buffer via parseCamt053Buffer', () => {
    const raw =
      '<?xml version="1.0" encoding="ISO-8859-1"?>' +
      '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02">' +
      '<BkToCstmrStmt><GrpHdr><MsgId>DE-1</MsgId><MsgPgntn><PgNb>1</PgNb><LastPgInd>false</LastPgInd></MsgPgntn></GrpHdr>' +
      '<Stmt><Id>S1</Id><Acct><Id><IBAN>DE89370400440532013000</IBAN></Id><Ccy>EUR</Ccy></Acct>' +
      '<Ntry><Amt Ccy="EUR">10.12345</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>INFO</Sts>' +
      '<BookgDt><DtTm>2026-05-01T10:00:00+02:00</DtTm></BookgDt>' +
      '<AddtlNtryInf>M\u00FCller &amp; S\u00F6hne</AddtlNtryInf></Ntry></Stmt></BkToCstmrStmt></Document>';
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);

    const doc = parseCamt053Buffer(bytes.buffer, 'legacy.xml');
    expect(doc.encoding).toBe('ISO-8859-1');
    expect(doc.groupHeader.pagination).toEqual({ pageNumber: '1', lastPage: false });
    expect(doc.statements[0]?.entries[0]?.primaryRemittance).toBe('Müller & Söhne');
    expect(doc.statements[0]?.entries[0]?.bookingDate).toBe('2026-05-01');
    expect(doc.statements[0]?.reconciliation.infoCount).toBe(1);
    expect(doc.statements[0]?.reconciliation.status).toBe('incomplete');
    expect(formatMoneyEu(doc.statements[0]!.entries[0]!.amount)).toBe('10,12345 EUR');
  });

  it('rejects empty, malformed, non-CAMT.053, and statement-less XML with actionable CamtParseError', () => {
    expect(() => parseCamt053Xml('   ', 'empty.xml')).toThrow(CamtParseError);
    expect(() => parseCamt053Xml('<Document><broken', 'broken.xml')).toThrow(/Invalid XML/);

    try {
      parseCamt053Xml(
        '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.052.001.08"><BkToCstmrAcctRpt/></Document>',
        'intraday.xml',
      );
      expect.unreachable('should reject camt.052');
    } catch (err) {
      expect(err).toBeInstanceOf(CamtParseError);
      expect((err as CamtParseError).code).toBe('UNSUPPORTED_MESSAGE_TYPE');
      expect((err as CamtParseError).detectedMessageType).toBe('camt.052.001.08');
    }

    expect(() => parseCamt053Xml('<Document><OtherRoot/></Document>', 'other.xml')).toThrow(
      /missing <BkToCstmrStmt>/,
    );

    expect(() =>
      parseCamt053Xml(
        '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt><GrpHdr><MsgId>X</MsgId></GrpHdr></BkToCstmrStmt></Document>',
        'nostmt.xml',
      ),
    ).toThrow(/contains no <Stmt>/);
  });

  it('handles edge cases: unknown version, missing namespace, NOTPROVIDED, ITBD, TxsSummry mismatch, invalid fields', () => {
    const edgeXml = `<?xml version="1.0" encoding="UTF-8"?>
      <Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.12">
        <BkToCstmrStmt>
          <GrpHdr><MsgId>EDGE-1</MsgId></GrpHdr>
          <Stmt>
            <Id>S-EDGE</Id>
            <CreDtTm>2026-01-10T10:00:00Z</CreDtTm>
            <Acct><Id><IBAN>NL91 ABNA 0417 1643 00</IBAN></Id></Acct>
            <Bal><Tp><CdOrPrtry><Cd>ITBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">100.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal>
            <Bal><Tp><CdOrPrtry><Cd>ITBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">100.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal>
            <TxsSummry>
              <TtlNtries><NbOfNtries>9</NbOfNtries><TtlNetNtryAmt>999.00</TtlNetNtryAmt><CdtDbtInd>CRDT</CdtDbtInd></TtlNtries>
              <TtlCdtNtries><NbOfNtries>5</NbOfNtries></TtlCdtNtries>
              <TtlDbtNtries><NbOfNtries>4</NbOfNtries></TtlDbtNtries>
            </TxsSummry>
            <Ntry>
              <Amt Ccy="USD">bad-amount</Amt>
              <CdtDbtInd>WEIRD</CdtDbtInd>
              <NtryDtls>
                <TxDtls>
                  <Refs><EndToEndId>NOTPROVIDED</EndToEndId></Refs>
                  <RmtInf><Strd><CdtrRefInf><Ref>RF99</Ref></CdtrRefInf><AddtlRmtInf>Extra</AddtlRmtInf></Strd></RmtInf>
                </TxDtls>
              </NtryDtls>
            </Ntry>
            <Ntry>
              <CdtDbtInd>CRDT</CdtDbtInd>
              <Sts><Prtry>BOOK</Prtry></Sts>
              <NtryDtls>
                <TxDtls>
                  <AddtlTxInf>Fallback tx info</AddtlTxInf>
                </TxDtls>
              </NtryDtls>
            </Ntry>
          </Stmt>
        </BkToCstmrStmt>
      </Document>`;

    const doc = parseCamt053Xml(edgeXml, 'edge.xml');
    expect(doc.warnings.some((w) => w.code === 'UNRECOGNIZED_SCHEMA_VERSION')).toBe(true);
    expect(doc.warnings.some((w) => w.code === 'INVALID_AMOUNT')).toBe(true);
    expect(doc.warnings.some((w) => w.code === 'INVALID_CDT_DBT_IND')).toBe(true);
    expect(doc.warnings.some((w) => w.code === 'MISSING_AMOUNT')).toBe(true);

    const stmt = doc.statements[0]!;
    expect(stmt.reconciliation.status).toBe('matched');
    expect(stmt.reconciliation.summaryMismatches.length).toBeGreaterThanOrEqual(4);
    expect(stmt.entries[0]?.endToEndId).toBeUndefined();
    expect(stmt.entries[0]?.endToEndIdRaw).toBe('NOTPROVIDED');
    expect(stmt.entries[0]?.primaryRemittance).toBe('RF99');
    expect(stmt.entries[1]?.primaryRemittance).toBe('Fallback tx info');
    expect(stmt.years).toEqual(['2026']);

    const noNsDoc = parseCamt053Xml(
      '<BkToCstmrStmt><Stmt><Ntry><Amt Ccy="EUR">1.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Ntry></Stmt></BkToCstmrStmt>',
      'nons.xml',
    );
    expect(noNsDoc.warnings.some((w) => w.code === 'MISSING_SCHEMA_NAMESPACE')).toBe(true);
    expect(noNsDoc.statements[0]?.entries[0]?.primaryRemittance).toBe('Other Transaction');
  });

  it('parses batch-without-TxDtls, ultimate parties, tx-level BkTxCd, ITAV, and invalid TxsSummry net', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
        <BkToCstmrStmt>
          <GrpHdr><MsgId>DETAIL-EDGE</MsgId></GrpHdr>
          <Stmt>
            <Id>S-DETAIL</Id>
            <Acct><Id><IBAN>DE89370400440532013000</IBAN></Id><Ccy>EUR</Ccy></Acct>
            <Bal><Tp><CdOrPrtry><Cd>ITAV</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">50.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal>
            <TxsSummry>
              <TtlNtries><NbOfNtries>2</NbOfNtries><TtlNetNtryAmt>not-num</TtlNetNtryAmt><CdtDbtInd>DBIT</CdtDbtInd></TtlNtries>
            </TxsSummry>
            <Ntry>
              <Amt Ccy="EUR">500.00</Amt>
              <CdtDbtInd>DBIT</CdtDbtInd>
              <Sts><Cd>BOOK</Cd></Sts>
              <BookgDt><Dt>2026-03-01</Dt></BookgDt>
              <NtryDtls>
                <Btch><NbOfTxs>5</NbOfTxs></Btch>
              </NtryDtls>
            </Ntry>
            <Ntry>
              <Amt Ccy="EUR">100.00</Amt>
              <CdtDbtInd>CRDT</CdtDbtInd>
              <Sts><Cd>CUSTOM</Cd></Sts>
              <BookgDt><Dt>2026-03-02</Dt></BookgDt>
              <AddtlNtryInf>/TRTP/SEPA/REMI/No party tags</AddtlNtryInf>
              <NtryDtls>
                <TxDtls>
                  <BkTxCd><Domn><Cd>PMNT</Cd><Fmly><Cd>RCDT</Cd><SubFmlyCd>INST</SubFmlyCd></Fmly></Domn></BkTxCd>
                  <Purp><Cd>SALA</Cd></Purp>
                  <RltdPties>
                    <UltmtDbtr><Pty><Nm>Ultimate Sender BV</Nm></Pty></UltmtDbtr>
                    <UltmtCdtr><Pty><Nm>Ultimate Receiver BV</Nm></Pty></UltmtCdtr>
                  </RltdPties>
                </TxDtls>
              </NtryDtls>
            </Ntry>
          </Stmt>
        </BkToCstmrStmt>
      </Document>`;

    const doc = parseCamt053Xml(xml, 'detail-edge.xml');
    expect(doc.warnings.some((w) => w.code === 'INVALID_SUMMARY_NET')).toBe(true);
    const stmt = doc.statements[0]!;
    expect(stmt.reconciliation.availableBalance?.code).toBe('ITAV');
    expect(stmt.entries[0]?.batch?.numberOfTxs).toBe(5);
    expect(stmt.entries[0]?.txDetails).toHaveLength(0);
    expect(stmt.entries[0]?.primaryRemittance).toBe('5 batch transactions');
    expect(stmt.entries[1]?.counterparty?.name).toBe('Ultimate Sender BV');
    expect(stmt.entries[1]?.txDetails[0]?.purposeCode).toBe('SALA');
    expect(stmt.entries[1]?.txDetails[0]?.bkTxCd?.label).toBe('SEPA Instant Credit');
  });

  it('covers unknown buffer encoding warning, bare root error, and proprietary balance/DBIT net summary', () => {
    const raw =
      '<?xml version="1.0" encoding="X-CUSTOM-99"?>' +
      '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">' +
      '<BkToCstmrStmt><GrpHdr><MsgId>ENC-W</MsgId><MsgPgntn><PgNb>2</PgNb><LastPgInd>true</LastPgInd></MsgPgntn></GrpHdr>' +
      '<Stmt><Id>S-ENC</Id>' +
      '<Bal><Tp><CdOrPrtry><Prtry>CUSTOMBAL</Prtry></CdOrPrtry></Tp><Amt>10.00</Amt><CdtDbtInd>DBIT</CdtDbtInd></Bal>' +
      '<TxsSummry><TtlNtries><NbOfNtries>abc</NbOfNtries><TtlNetNtryAmt>10.00</TtlNetNtryAmt><CdtDbtInd>DBIT</CdtDbtInd></TtlNtries></TxsSummry>' +
      '<Ntry><Amt>10.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><RvslInd>1</RvslInd></Ntry>' +
      '</Stmt></BkToCstmrStmt></Document>';
    const bytes = new TextEncoder().encode(raw);
    const doc = parseCamt053Buffer(bytes.buffer, 'enc-warn.xml');
    expect(doc.warnings.some((w) => w.code === 'UNKNOWN_ENCODING')).toBe(true);
    expect(doc.groupHeader.pagination).toEqual({ pageNumber: '2', lastPage: true });
    expect(doc.statements[0]?.currency).toBe('EUR');
    expect(doc.statements[0]?.balances[0]?.code).toBe('CUSTOMBAL');
    expect(doc.statements[0]?.entries[0]?.isReversal).toBe(true);

    expect(() => parseCamt053Xml('<Document/>', 'bare.xml')).toThrow(/missing <BkToCstmrStmt>/);
  });
});

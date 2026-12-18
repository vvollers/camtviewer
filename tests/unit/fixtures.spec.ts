import { describe, expect, it } from 'vitest';

const fixtures = import.meta.glob<string>('../fixtures/camt053/*.xml', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const fixtureEntries = Object.entries(fixtures);

describe('synthetic CAMT.053 fixtures', () => {
  it('loads the expected synthetic fixture files', () => {
    expect(fixtureEntries.length).toBeGreaterThanOrEqual(4);
  });

  it.each(fixtureEntries)('%s is well-formed ISO 20022 camt.053 XML', (_path, raw) => {
    const doc = new DOMParser().parseFromString(raw, 'application/xml');

    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(doc.documentElement.localName).toBe('Document');
    expect(doc.documentElement.namespaceURI).toMatch(
      /^urn:iso:std:iso:20022:tech:xsd:camt\.053\.001\.\d{2}$/,
    );
    expect(doc.getElementsByTagName('Stmt').length).toBeGreaterThanOrEqual(1);
  });
});

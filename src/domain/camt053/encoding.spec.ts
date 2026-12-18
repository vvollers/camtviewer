import { describe, expect, it } from 'vitest';
import { decodeXmlBuffer } from './encoding';

function asciiToBuffer(str: string): ArrayBuffer {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes.buffer;
}

describe('decodeXmlBuffer', () => {
  it('decodes UTF-8 without BOM', () => {
    const buf = new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8"?><Doc>€äöü</Doc>');
    const res = decodeXmlBuffer(buf.buffer);
    expect(res.encoding).toBe('UTF-8');
    expect(res.text).toContain('€äöü');
    expect(res.warning).toBeUndefined();
  });

  it('decodes UTF-8 without encoding declaration', () => {
    const buf = new TextEncoder().encode('<Doc>Hello</Doc>');
    const res = decodeXmlBuffer(buf.buffer);
    expect(res.encoding).toBe('utf-8');
    expect(res.text).toBe('<Doc>Hello</Doc>');
  });

  it('strips UTF-8 BOM', () => {
    const body = new TextEncoder().encode('<Doc>BOM</Doc>');
    const bytes = new Uint8Array(3 + body.length);
    bytes.set([0xef, 0xbb, 0xbf], 0);
    bytes.set(body, 3);
    const res = decodeXmlBuffer(bytes.buffer);
    expect(res.encoding).toBe('utf-8');
    expect(res.text).toBe('<Doc>BOM</Doc>');
  });

  it('decodes UTF-16LE and UTF-16BE BOMs', () => {
    // '<A/>' in UTF-16LE with BOM FF FE
    const le = new Uint8Array([0xff, 0xfe, 0x3c, 0x00, 0x41, 0x00, 0x2f, 0x00, 0x3e, 0x00]);
    expect(decodeXmlBuffer(le.buffer)).toEqual({ text: '<A/>', encoding: 'utf-16le' });

    // '<A/>' in UTF-16BE with BOM FE FF
    const be = new Uint8Array([0xfe, 0xff, 0x00, 0x3c, 0x00, 0x41, 0x00, 0x2f, 0x00, 0x3e]);
    expect(decodeXmlBuffer(be.buffer)).toEqual({ text: '<A/>', encoding: 'utf-16be' });
  });

  it('decodes legacy ISO-8859-1 and windows-1252 umlauts and € symbol accurately', () => {
    // Müller GmbH — ü = 0xFC, ß = 0xDF in ISO-8859-1/win-1252
    const xml = '<?xml version="1.0" encoding="ISO-8859-1"?><Doc>M\u00FCller Stra\u00DFe</Doc>';
    const res = decodeXmlBuffer(asciiToBuffer(xml));
    expect(res.encoding).toBe('ISO-8859-1');
    expect(res.text).toContain('Müller Straße');

    const win = '<?xml version="1.0" encoding="windows-1252"?><Doc>Preis 10\u0080</Doc>';
    const winRes = decodeXmlBuffer(asciiToBuffer(win));
    expect(winRes.text).toContain('Preis 10€');

    const latin9 = '<?xml version="1.0" encoding="ISO-8859-15"?><Doc>Test</Doc>';
    expect(decodeXmlBuffer(asciiToBuffer(latin9)).text).toContain('Test');
  });

  it('falls back to UTF-8 with warning on unknown encoding label', () => {
    const xml = '<?xml version="1.0" encoding="X-FAKE-CHARSET"?><Doc>Fallback</Doc>';
    const res = decodeXmlBuffer(asciiToBuffer(xml));
    expect(res.encoding).toBe('utf-8');
    expect(res.text).toContain('Fallback');
    expect(res.warning?.code).toBe('UNKNOWN_ENCODING');
  });
});

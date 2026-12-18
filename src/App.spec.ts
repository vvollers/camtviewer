import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import App from './App.vue';

describe('App', () => {
  it('renders the local-only starter shell', () => {
    const wrapper = mount(App);
    expect(wrapper.get('h1').text()).toBe('CAMT.053 Statement Viewer');
    expect(wrapper.text()).toContain('Local-only');
  });

  it('supports XML namespace parsing in jsdom test environment', () => {
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">' +
      '<BkToCstmrStmt><GrpHdr><MsgId>MSG-001</MsgId></GrpHdr></BkToCstmrStmt>' +
      '</Document>';
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    expect(doc.documentElement.namespaceURI).toBe('urn:iso:std:iso:20022:tech:xsd:camt.053.001.08');
    expect(doc.getElementsByTagName('MsgId')[0]?.textContent).toBe('MSG-001');
  });
});

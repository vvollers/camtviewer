import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import App from './App.vue';
import { initAgGrid } from './lib/agGrid';

describe('App', () => {
  beforeEach(() => {
    initAgGrid();
    setActivePinia(createPinia());
    localStorage.clear();
  });

  it('renders the empty upload state with local-only indicator and sample CTA', () => {
    const wrapper = mount(App, {
      global: {
        plugins: [createPinia()],
        stubs: {
          LedgerGrid: { template: '<div data-testid="ledger-stub" />' },
        },
      },
    });
    expect(wrapper.get('h1').text()).toBe('Inspect ISO 20022 CAMT.053 Statements');
    expect(wrapper.text()).toContain('Local-only · Memory');
    expect(wrapper.text()).toContain('Load Sample Statement');
  });

  it('loads the bundled sample statement, displays EU reconciliation, and clears session', async () => {
    const pinia = createPinia();
    const wrapper = mount(App, {
      global: {
        plugins: [pinia],
        stubs: {
          LedgerGrid: { template: '<div data-testid="ledger-stub" />' },
        },
      },
    });

    const sampleBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Load Sample Statement'));
    expect(sampleBtn).toBeDefined();
    await sampleBtn!.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Acme BV Operating Account');
    expect(wrapper.text()).toContain('18.450,00 EUR');
    expect(wrapper.text()).toContain('28.802,75 EUR');
    expect(wrapper.text()).toContain('Reconciled');
    expect(wrapper.find('[data-testid="ledger-stub"]').exists()).toBe(true);

    const clearBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Clear');
    expect(clearBtn).toBeDefined();
    await clearBtn!.trigger('click');
    await flushPromises();

    expect(wrapper.get('h1').text()).toBe('Inspect ISO 20022 CAMT.053 Statements');
  });
});

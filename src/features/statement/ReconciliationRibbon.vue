<script setup lang="ts">
import { AlertTriangle, Check, HelpCircle } from '@lucide/vue';
import { computed } from 'vue';
import UiBadge from '@/components/ui/UiBadge.vue';
import UiCopyButton from '@/components/ui/UiCopyButton.vue';
import { formatMoneyEu, type CamtStatement, type MoneyAmount } from '@/domain/camt053';
import { formatDateRange } from '@/utils/date';
import { formatIban, normalizeIban, redactIban } from '@/utils/iban';

const props = defineProps<{
  statement: CamtStatement;
  schemaVersion: string;
  privacyMode: boolean;
}>();

const rec = computed(() => props.statement.reconciliation);

const displayAccountName = computed(() => {
  if (props.privacyMode) return 'Redacted Account';
  return (
    props.statement.account.name ??
    props.statement.account.ownerName ??
    `Statement ${props.statement.statementId}`
  );
});

const displayAccountId = computed(() => {
  const { iban, otherId } = props.statement.account;
  if (iban) {
    return props.privacyMode ? redactIban(iban) : formatIban(iban);
  }
  if (otherId) {
    return props.privacyMode ? '•••• ••••' : otherId;
  }
  return '';
});

const copyableAccountId = computed(() => {
  if (props.privacyMode) return '';
  if (props.statement.account.iban) return normalizeIban(props.statement.account.iban);
  return props.statement.account.otherId ?? '';
});

const periodLabel = computed(() =>
  formatDateRange(props.statement.fromDate, props.statement.toDate),
);

function formatAmount(
  amount: MoneyAmount | undefined,
  showSign: 'always' | 'negative-only' = 'negative-only',
): string {
  if (!amount) return '—';
  if (props.privacyMode) return `••••,•• ${amount.currency}`;
  return formatMoneyEu(amount, { showSign, showCurrency: true });
}

function formatDebitTotal(amount: MoneyAmount): string {
  if (props.privacyMode) return `••••,•• ${amount.currency}`;
  if (amount.minorUnits === 0n)
    return formatMoneyEu(amount, { showSign: 'never', showCurrency: true });
  return `\u2212${formatMoneyEu(amount, { showSign: 'never', showCurrency: true })}`;
}
</script>

<template>
  <section
    aria-label="Account summary and balance reconciliation"
    class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border bg-surface px-4 py-3"
  >
    <!-- Left: Account identity -->
    <div class="min-w-0">
      <h1 class="truncate text-base font-semibold tracking-[-0.015em] text-ink">
        {{ displayAccountName }}
      </h1>
      <div class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        <span
          v-if="displayAccountId"
          class="inline-flex items-center gap-1 font-mono text-ink-secondary"
        >
          <span>{{ displayAccountId }}</span>
          <UiCopyButton
            v-if="copyableAccountId"
            :value="copyableAccountId"
            label="Copy IBAN / account identifier"
            class="size-5"
          />
        </span>

        <span v-if="statement.account.bic" class="font-mono">
          BIC {{ statement.account.bic }}
        </span>

        <span class="font-mono">Schema {{ schemaVersion }}</span>

        <span v-if="periodLabel" class="font-mono tabular-nums">
          {{ periodLabel }}<template v-if="statement.periodDerived"> (derived)</template>
        </span>
      </div>
    </div>

    <!-- Right: Hairline-separated Reconciliation metrics -->
    <div class="flex flex-wrap items-center gap-y-2">
      <div class="pr-4">
        <div class="text-[11px] font-medium text-ink-muted">
          Opening ({{ rec.openingBalance?.code ?? 'N/A' }})
        </div>
        <div class="mt-0.5 text-[15px] font-semibold tracking-tight text-ink tabular-nums">
          {{ formatAmount(rec.openingBalance?.amount) }}
        </div>
      </div>

      <div class="border-l border-border px-4">
        <div class="text-[11px] font-medium text-ink-muted">
          Credits ({{ rec.bookedCreditCount }})
        </div>
        <div class="mt-0.5 text-[15px] font-semibold tracking-tight text-credit tabular-nums">
          {{ formatAmount(rec.bookedCreditTotal, 'always') }}
        </div>
      </div>

      <div class="border-l border-border px-4">
        <div class="text-[11px] font-medium text-ink-muted">
          Debits ({{ rec.bookedDebitCount }})
        </div>
        <div class="mt-0.5 text-[15px] font-semibold tracking-tight text-ink tabular-nums">
          {{ formatDebitTotal(rec.bookedDebitTotal) }}
        </div>
      </div>

      <div class="border-l border-border px-4">
        <div class="text-[11px] font-medium text-ink-muted">
          Closing ({{ rec.closingBalance?.code ?? 'N/A' }})
        </div>
        <div class="mt-0.5 text-[15px] font-semibold tracking-tight text-ink tabular-nums">
          {{ formatAmount(rec.closingBalance?.amount) }}
        </div>
      </div>

      <div class="flex flex-col items-end border-l border-border pl-4">
        <UiBadge v-if="rec.status === 'matched'" tone="credit" class="px-2.5 py-1 text-xs">
          <Check class="size-3.5" :stroke-width="2.25" aria-hidden="true" />
          <span>Reconciled</span>
        </UiBadge>
        <UiBadge v-else-if="rec.status === 'mismatch'" tone="warning" class="px-2.5 py-1 text-xs">
          <AlertTriangle class="size-3.5" :stroke-width="2" aria-hidden="true" />
          <span>Mismatch Δ {{ formatAmount(rec.delta, 'always') }}</span>
        </UiBadge>
        <UiBadge v-else tone="neutral" class="px-2.5 py-1 text-xs">
          <HelpCircle class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          <span>Incomplete balances</span>
        </UiBadge>

        <div
          v-if="rec.availableBalance"
          class="mt-1 font-mono text-[11px] text-ink-muted tabular-nums"
        >
          {{ rec.availableBalance.code }}: {{ formatAmount(rec.availableBalance.amount) }}
        </div>
      </div>
    </div>
  </section>
</template>

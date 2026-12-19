<script setup lang="ts">
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Link2,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from '@lucide/vue';
import { onClickOutside } from '@vueuse/core';
import { computed, nextTick, ref, watch } from 'vue';
import UiBadge from '@/components/ui/UiBadge.vue';
import UiCopyButton from '@/components/ui/UiCopyButton.vue';
import {
  extractPdfDisplayName,
  formatMoneyEu,
  type CamtEntry,
  type MoneyAmount,
} from '@/domain/camt053';
import { TAG_COLOR_STYLES } from '@/features/tags/tagColors';
import TagPill from '@/features/tags/TagPill.vue';
import { useTagsStore } from '@/stores/tags';
import { formatIsoDate } from '@/utils/date';
import { formatIban, normalizeIban } from '@/utils/iban';
import RawXmlViewer from './RawXmlViewer.vue';

type InspectorTab = 'details' | 'refs' | 'xml';

const props = defineProps<{
  entry: CamtEntry | undefined;
  canStepPrev?: boolean;
  canStepNext?: boolean;
  showCloseButton?: boolean;
  focusPdfTrigger?: number;
}>();

const emit = defineEmits<{
  close: [];
  stepPrev: [];
  stepNext: [];
  openPdf: [entryId: string];
}>();

const tagsStore = useTagsStore();
const activeTab = ref<InspectorTab>('details');
const addTagOpen = ref(false);
const addTagQuery = ref('');
const addTagPopoverRef = ref<HTMLElement | null>(null);
const addTagInputRef = ref<HTMLInputElement | null>(null);

const pdfFormOpen = ref(false);
const pdfUrlDraft = ref('');
const pdfUrlError = ref('');
const pdfInputRef = ref<HTMLInputElement | null>(null);

onClickOutside(addTagPopoverRef, () => {
  addTagOpen.value = false;
});

watch(
  () => props.entry?.id,
  () => {
    addTagOpen.value = false;
    addTagQuery.value = '';
    pdfFormOpen.value = false;
    pdfUrlDraft.value = '';
    pdfUrlError.value = '';
    // Keep Details tab default when switching entries unless already inspecting XML
    if (!props.entry) {
      activeTab.value = 'details';
    }
  },
);

watch(
  () => props.focusPdfTrigger,
  (trigger) => {
    if (!trigger || !props.entry) return;
    openPdfForm();
  },
);

const entryPdfUrl = computed(() => {
  void tagsStore.pdfLinksVersion;
  if (!props.entry) return undefined;
  return tagsStore.getPdfLink(props.entry.fingerprint);
});

const entryPdfName = computed(() =>
  entryPdfUrl.value ? extractPdfDisplayName(entryPdfUrl.value) : '',
);

function openPdfForm(): void {
  pdfFormOpen.value = true;
  pdfUrlDraft.value = entryPdfUrl.value ?? '';
  pdfUrlError.value = '';
  nextTick(() => {
    pdfInputRef.value?.focus();
    pdfInputRef.value?.select();
  });
}

function cancelPdfForm(): void {
  pdfFormOpen.value = false;
  pdfUrlDraft.value = '';
  pdfUrlError.value = '';
}

function handleSavePdfUrl(): void {
  if (!props.entry) return;
  const result = tagsStore.setPdfLink(props.entry.fingerprint, pdfUrlDraft.value);
  if (!result.ok) {
    pdfUrlError.value = result.error;
    return;
  }
  pdfFormOpen.value = false;
  pdfUrlDraft.value = '';
  pdfUrlError.value = '';
}

function handleRemovePdfUrl(): void {
  if (!props.entry) return;
  tagsStore.removePdfLink(props.entry.fingerprint);
  pdfFormOpen.value = false;
  pdfUrlError.value = '';
}

const entryTags = computed(() => {
  void tagsStore.mutationVersion;
  if (!props.entry) return [];
  return tagsStore.getEntryTags(props.entry.fingerprint);
});

const entryTagIdSet = computed(() => new Set(entryTags.value.map((t) => t.id)));

const availableTagsToAdd = computed(() => {
  const q = addTagQuery.value.trim().toLowerCase();
  return tagsStore.tagList.filter((t) => !q || t.name.toLowerCase().includes(q));
});

const canCreateTagInline = computed(() => {
  const q = addTagQuery.value.trim();
  return q.length > 0 && !tagsStore.findTagByName(q);
});

function toggleAddTagPopover(): void {
  addTagOpen.value = !addTagOpen.value;
  if (addTagOpen.value) {
    addTagQuery.value = '';
    nextTick(() => addTagInputRef.value?.focus());
  }
}

function handleToggleEntryTag(tagId: string): void {
  if (!props.entry) return;
  tagsStore.toggleTagOnEntry(props.entry.fingerprint, tagId);
}

function handleCreateAndAddTag(): void {
  if (!props.entry) return;
  const created = tagsStore.createTag(addTagQuery.value);
  if (!created) return;
  tagsStore.addTagsToEntries([props.entry.fingerprint], [created.id]);
  addTagQuery.value = '';
}

const firstTx = computed(() => props.entry?.txDetails[0]);

const counterpartyRole = computed(() =>
  props.entry?.creditDebit === 'CRDT' ? 'DEBTOR' : 'CREDITOR',
);

const formattedAmount = computed(() => {
  if (!props.entry) return '';
  return formatMoneyEu(props.entry.amount, { showSign: 'always', showCurrency: true });
});

const copyableAmount = computed(() => {
  if (!props.entry) return '';
  return formatMoneyEu(props.entry.amount, {
    showSign: 'always',
    minusSign: 'ascii',
    showCurrency: false,
  });
});

function displayIban(iban?: string): string {
  return iban ? formatIban(iban) : '';
}

function displayChildAmount(amount?: MoneyAmount): string {
  if (!amount) return '';
  return formatMoneyEu(amount, { showSign: 'always', showCurrency: false });
}

const isoRefsList = computed(() => {
  const e = props.entry;
  if (!e) return [];
  const r = firstTx.value?.references;
  const rows: Array<{ label: string; value: string; note?: string }> = [];

  if (e.entryRef) rows.push({ label: 'Entry Ref', value: e.entryRef });
  if (e.acctSvcrRef) rows.push({ label: 'Bank Ref (AcctSvcrRef)', value: e.acctSvcrRef });
  if (r?.endToEndId) {
    rows.push({ label: 'EndToEndId', value: r.endToEndId });
  } else if (r?.endToEndIdRaw) {
    rows.push({
      label: 'EndToEndId (raw)',
      value: r.endToEndIdRaw,
      note: 'SEPA sentinel for absent E2E ID',
    });
  }
  if (r?.uetr) rows.push({ label: 'UETR', value: r.uetr });
  if (r?.msgId) rows.push({ label: 'MsgId', value: r.msgId });
  if (r?.pmtInfId) rows.push({ label: 'PmtInfId', value: r.pmtInfId });
  if (r?.instrId) rows.push({ label: 'InstrId', value: r.instrId });
  if (r?.txId) rows.push({ label: 'TxId', value: r.txId });
  if (r?.mndtId) rows.push({ label: 'Mandate ID (MndtId)', value: r.mndtId });
  if (r?.chqNb) rows.push({ label: 'Cheque Nr', value: r.chqNb });
  if (firstTx.value?.purposeCode) {
    rows.push({ label: 'Purpose Code', value: firstTx.value.purposeCode });
  }
  if (e.batch?.msgId) rows.push({ label: 'Batch MsgId', value: e.batch.msgId });
  if (e.batch?.pmtInfId) rows.push({ label: 'Batch PmtInfId', value: e.batch.pmtInfId });

  return rows;
});
</script>

<template>
  <div class="flex h-full flex-col bg-surface text-xs">
    <!-- Empty Inspector Placeholder -->
    <div
      v-if="!entry"
      class="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center"
    >
      <div class="flex size-10 items-center justify-center rounded-lg bg-surface-subtle">
        <FileText class="size-5 text-ink-muted" :stroke-width="1.75" aria-hidden="true" />
      </div>
      <p class="mt-3 text-sm font-semibold text-ink">Transaction Inspector</p>
      <p class="mt-1 max-w-[28ch] text-xs leading-5 text-ink-muted">
        Select any ledger row to inspect counterparty details, SEPA remittance tags, ISO 20022
        references, and raw &lt;Ntry&gt; XML.
      </p>
    </div>

    <!-- Populated Entry Inspector -->
    <template v-else>
      <!-- Header -->
      <div class="border-b border-border px-4 pt-3.5 pb-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono text-[11px] font-semibold text-ink-muted">
              {{ entry.status }} · {{ entry.creditDebit }}
            </span>
            <UiBadge v-if="entry.isReversal" tone="warning">Reversal</UiBadge>
            <UiBadge v-if="entry.batch" tone="accent">
              Batch ({{ entry.batch.numberOfTxs ?? entry.txDetails.length }})
            </UiBadge>
          </div>

          <div class="flex items-center gap-1">
            <span v-if="entry.entryRef" class="mr-1 font-mono text-[11px] text-ink-muted">
              {{ entry.entryRef }}
            </span>
            <button
              type="button"
              :disabled="!canStepPrev"
              aria-label="Previous transaction"
              title="Previous transaction"
              class="inline-flex size-6 items-center justify-center rounded text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-35 cursor-pointer"
              @click="emit('stepPrev')"
            >
              <ChevronUp class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
            </button>
            <button
              type="button"
              :disabled="!canStepNext"
              aria-label="Next transaction"
              title="Next transaction"
              class="inline-flex size-6 items-center justify-center rounded text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-35 cursor-pointer"
              @click="emit('stepNext')"
            >
              <ChevronDown class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
            </button>
            <button
              v-if="showCloseButton"
              type="button"
              aria-label="Close transaction inspector"
              title="Close (Escape)"
              class="inline-flex size-6 items-center justify-center rounded text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
              @click="emit('close')"
            >
              <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div class="mt-1.5 flex items-center gap-1.5">
          <div
            :class="[
              'font-mono text-xl font-bold tracking-tight tabular-nums',
              entry.creditDebit === 'CRDT' ? 'text-credit' : 'text-ink',
            ]"
          >
            {{ formattedAmount }}
          </div>
          <UiCopyButton v-if="copyableAmount" :value="copyableAmount" label="Copy signed amount" />
        </div>

        <div class="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
          Booked {{ formatIsoDate(entry.bookingDate) || '—' }}
          <span aria-hidden="true"> · </span>
          Value {{ formatIsoDate(entry.valueDate) || '—' }}
        </div>

        <!-- Entry Tags Section -->
        <div ref="addTagPopoverRef" class="relative mt-2.5 flex flex-wrap items-center gap-1">
          <Tag
            class="mr-0.5 size-3 shrink-0 text-ink-muted"
            :stroke-width="1.75"
            aria-hidden="true"
          />
          <TagPill
            v-for="tag in entryTags"
            :key="tag.id"
            :tag="tag"
            compact
            removable
            @remove="tagsStore.removeTagsFromEntries([entry.fingerprint], [$event])"
          />
          <button
            type="button"
            :aria-expanded="addTagOpen"
            class="inline-flex h-5 items-center gap-0.5 rounded-full border border-dashed border-border-strong px-2 text-[11px] font-medium text-ink-muted transition-colors hover:border-accent hover:text-accent cursor-pointer"
            @click="toggleAddTagPopover"
          >
            <Plus class="size-2.5" :stroke-width="2.25" aria-hidden="true" />
            <span>Add tag</span>
          </button>

          <!-- Inline Inspector Tag Picker Popover -->
          <div
            v-if="addTagOpen"
            role="dialog"
            aria-label="Edit tags for this transaction"
            class="absolute top-full left-0 z-40 mt-1.5 w-60 rounded-lg border border-border-strong bg-surface p-2 shadow-xl"
          >
            <input
              ref="addTagInputRef"
              v-model="addTagQuery"
              type="text"
              maxlength="40"
              aria-label="Search or create tag"
              placeholder="Search or create tag…"
              class="h-7 w-full rounded border border-border-strong bg-surface px-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              @keydown.enter.prevent="
                canCreateTagInline
                  ? handleCreateAndAddTag()
                  : availableTagsToAdd[0] && handleToggleEntryTag(availableTagsToAdd[0].id)
              "
              @keydown.escape.prevent="addTagOpen = false"
            />
            <div class="mt-1.5 max-h-44 overflow-y-auto space-y-0.5">
              <button
                v-if="canCreateTagInline"
                type="button"
                class="flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left text-xs font-medium text-accent hover:bg-accent-soft cursor-pointer"
                @click="handleCreateAndAddTag"
              >
                <Plus class="size-3 shrink-0" :stroke-width="2" aria-hidden="true" />
                <span class="truncate">Create &ldquo;{{ addTagQuery.trim() }}&rdquo;</span>
              </button>
              <button
                v-for="tag in availableTagsToAdd"
                :key="tag.id"
                type="button"
                class="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs text-ink-secondary hover:bg-surface-subtle hover:text-ink cursor-pointer"
                @click="handleToggleEntryTag(tag.id)"
              >
                <span class="flex min-w-0 items-center gap-1.5">
                  <span
                    :class="['size-2 shrink-0 rounded-full', TAG_COLOR_STYLES[tag.color].dot]"
                    aria-hidden="true"
                  />
                  <span class="truncate font-medium text-ink">{{ tag.name }}</span>
                </span>
                <span
                  v-if="entryTagIdSet.has(tag.id)"
                  class="text-[10px] font-semibold text-accent"
                >
                  Tagged
                </span>
              </button>
              <p
                v-if="availableTagsToAdd.length === 0 && !canCreateTagInline"
                class="px-2 py-2 text-center text-[11px] text-ink-muted"
              >
                Type a tag name and press Enter.
              </p>
            </div>
          </div>
        </div>

        <!-- External PDF Link Section -->
        <div class="mt-2.5 border-t border-border/70 pt-2.5">
          <!-- Linked PDF Pill Card -->
          <div
            v-if="entryPdfUrl && !pdfFormOpen"
            class="flex items-center justify-between gap-2 rounded-md border border-teal-300/80 bg-teal-50/80 px-2.5 py-1.5 dark:border-teal-800/80 dark:bg-teal-950/40"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-1.5 text-left text-teal-900 hover:underline dark:text-teal-200 cursor-pointer"
              :title="`View linked PDF: ${entryPdfUrl}`"
              @click="emit('openPdf', entry.id)"
            >
              <FileText
                class="size-3.5 shrink-0 text-teal-700 dark:text-teal-300"
                :stroke-width="1.75"
                aria-hidden="true"
              />
              <span class="truncate text-[11px] font-semibold">{{ entryPdfName }}</span>
            </button>
            <div class="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                aria-label="View linked PDF"
                title="View PDF in modal (or double-click row)"
                class="rounded px-1.5 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:text-teal-200 dark:hover:bg-teal-900/70 cursor-pointer"
                @click="emit('openPdf', entry.id)"
              >
                View
              </button>
              <a
                :href="entryPdfUrl"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open PDF in new tab"
                title="Open PDF in new tab"
                class="inline-flex size-6 items-center justify-center rounded text-teal-700 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-900/70"
              >
                <ExternalLink class="size-3" :stroke-width="1.75" aria-hidden="true" />
              </a>
              <button
                type="button"
                aria-label="Edit PDF link"
                title="Edit PDF link"
                class="inline-flex size-6 items-center justify-center rounded text-teal-700 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-900/70 cursor-pointer"
                @click="openPdfForm"
              >
                <Pencil class="size-3" :stroke-width="1.75" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Remove PDF link"
                title="Remove PDF link"
                class="inline-flex size-6 items-center justify-center rounded text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                @click="handleRemovePdfUrl"
              >
                <Trash2 class="size-3" :stroke-width="1.75" aria-hidden="true" />
              </button>
            </div>
          </div>

          <!-- Inline Attach / Edit PDF Form -->
          <form v-else-if="pdfFormOpen" class="space-y-1.5" @submit.prevent="handleSavePdfUrl">
            <div class="flex items-center gap-1.5">
              <input
                ref="pdfInputRef"
                v-model="pdfUrlDraft"
                type="url"
                aria-label="External PDF URL"
                placeholder="https://…/invoice.pdf"
                class="h-7 min-w-0 flex-1 rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                @keydown.escape.prevent="cancelPdfForm"
              />
              <button
                type="submit"
                class="inline-flex h-7 shrink-0 items-center rounded bg-accent px-2.5 text-[11px] font-medium text-white hover:bg-accent-hover dark:text-slate-950 cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                class="inline-flex h-7 shrink-0 items-center rounded border border-border-strong px-2 text-[11px] text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
                @click="cancelPdfForm"
              >
                Cancel
              </button>
            </div>
            <p v-if="pdfUrlError" class="text-[11px] font-medium text-danger" role="alert">
              {{ pdfUrlError }}
            </p>
          </form>

          <!-- Empty Attach Button -->
          <button
            v-else
            type="button"
            class="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-border-strong px-2.5 text-[11px] font-medium text-ink-muted transition-colors hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
            @click="openPdfForm"
          >
            <Link2 class="size-3" :stroke-width="1.75" aria-hidden="true" />
            <span>Attach external PDF link</span>
          </button>
        </div>
      </div>

      <!-- Tabs -->
      <div role="tablist" aria-label="Inspector sections" class="flex border-b border-border px-4">
        <button
          v-for="tab in [
            { id: 'details', label: 'Details' },
            { id: 'refs', label: 'ISO Refs' },
            { id: 'xml', label: 'Raw XML' },
          ] as const"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          :class="[
            '-mb-px mr-4 border-b-2 py-2.5 text-xs font-medium transition-colors cursor-pointer',
            activeTab === tab.id
              ? 'border-accent text-accent font-semibold'
              : 'border-transparent text-ink-muted hover:text-ink',
          ]"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Tab Body -->
      <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <!-- Details Tab -->
        <div v-if="activeTab === 'details'" class="space-y-5">
          <!-- Counterparty -->
          <section
            v-if="entry.counterparty || firstTx?.ultimateDebtor || firstTx?.ultimateCreditor"
          >
            <h2 class="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              Counterparty ({{ counterpartyRole }})
            </h2>
            <dl class="mt-2 space-y-2">
              <div
                v-if="entry.counterparty?.name"
                class="grid grid-cols-[76px_1fr] items-start gap-2"
              >
                <dt class="text-ink-muted">Name</dt>
                <dd class="font-semibold text-ink break-words">
                  {{ entry.counterparty.name }}
                </dd>
              </div>
              <div
                v-if="entry.counterparty?.iban"
                class="grid grid-cols-[76px_1fr] items-center gap-2"
              >
                <dt class="text-ink-muted">IBAN</dt>
                <dd class="flex items-center gap-1 font-mono text-[11px] font-medium text-ink">
                  <span class="break-all">{{ displayIban(entry.counterparty.iban) }}</span>
                  <UiCopyButton
                    :value="normalizeIban(entry.counterparty.iban)"
                    label="Copy counterparty IBAN"
                    class="size-5"
                  />
                </dd>
              </div>
              <div
                v-if="entry.counterparty?.otherAccountId"
                class="grid grid-cols-[76px_1fr] items-center gap-2"
              >
                <dt class="text-ink-muted">Account</dt>
                <dd class="font-mono text-[11px] text-ink">
                  {{ entry.counterparty.otherAccountId }}
                </dd>
              </div>
              <div
                v-if="entry.counterparty?.bic"
                class="grid grid-cols-[76px_1fr] items-center gap-2"
              >
                <dt class="text-ink-muted">BIC</dt>
                <dd class="font-mono text-[11px] font-medium text-ink">
                  {{ entry.counterparty.bic }}
                </dd>
              </div>
              <div
                v-if="entry.counterparty?.creditorSchemeId"
                class="grid grid-cols-[76px_1fr] items-center gap-2"
              >
                <dt class="text-ink-muted">Creditor ID</dt>
                <dd class="font-mono text-[11px] text-ink">
                  {{ entry.counterparty.creditorSchemeId }}
                </dd>
              </div>
              <div
                v-if="firstTx?.ultimateDebtor?.name"
                class="grid grid-cols-[76px_1fr] items-start gap-2"
              >
                <dt class="text-ink-muted">Ult. Debtor</dt>
                <dd class="text-ink">{{ firstTx.ultimateDebtor.name }}</dd>
              </div>
              <div
                v-if="firstTx?.ultimateCreditor?.name"
                class="grid grid-cols-[76px_1fr] items-start gap-2"
              >
                <dt class="text-ink-muted">Ult. Creditor</dt>
                <dd class="text-ink">{{ firstTx.ultimateCreditor.name }}</dd>
              </div>
            </dl>
          </section>

          <!-- Remittance & SEPA Tags -->
          <section>
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                Remittance &amp; SEPA Tags
              </h2>
              <UiBadge v-if="entry.parsedTags.dialect === 'dk-sepa'" tone="accent">
                German DK Tags
              </UiBadge>
              <UiBadge v-else-if="entry.parsedTags.dialect === 'abn-amro'" tone="accent">
                ABN AMRO Tags
              </UiBadge>
            </div>

            <div class="mt-2 rounded-md border border-border bg-surface-subtle/50 p-3">
              <p class="leading-5 text-ink break-words">
                {{ entry.primaryRemittance }}
              </p>

              <!-- Structured Ref + EndToEndId + Parsed SEPA Tags -->
              <dl
                v-if="entry.structuredRef || entry.endToEndId || entry.parsedTags.tags.length > 0"
                class="mt-2.5 space-y-1.5 border-t border-border pt-2.5"
              >
                <div
                  v-if="entry.structuredRef"
                  class="grid grid-cols-[64px_1fr] items-center gap-2"
                >
                  <dt class="font-mono text-[11px] font-semibold text-accent">RF REF</dt>
                  <dd
                    class="flex min-w-0 items-center justify-between gap-1 font-mono text-[11px] text-ink"
                  >
                    <span class="truncate">{{ entry.structuredRef }}</span>
                    <UiCopyButton
                      :value="entry.structuredRef"
                      label="Copy structured creditor reference"
                      class="size-5"
                    />
                  </dd>
                </div>

                <div v-if="entry.endToEndId" class="grid grid-cols-[64px_1fr] items-center gap-2">
                  <dt class="font-mono text-[11px] font-semibold text-accent">EREF</dt>
                  <dd
                    class="flex min-w-0 items-center justify-between gap-1 font-mono text-[11px] text-ink"
                  >
                    <span class="truncate">{{ entry.endToEndId }}</span>
                    <UiCopyButton
                      :value="entry.endToEndId"
                      label="Copy End-to-End ID"
                      class="size-5"
                    />
                  </dd>
                </div>

                <div
                  v-for="(tag, idx) in entry.parsedTags.tags"
                  :key="`${tag.key}-${idx}`"
                  class="grid grid-cols-[64px_1fr] items-start gap-2"
                >
                  <dt class="font-mono text-[11px] font-semibold text-accent" :title="tag.label">
                    {{ tag.key }}
                  </dt>
                  <dd class="break-words text-[11px] text-ink">
                    {{ tag.value }}
                  </dd>
                </div>
              </dl>

              <!-- Raw multi-line Ustrd & AddtlNtryInf -->
              <div
                v-if="
                  (firstTx && firstTx.remittance.unstructured.length > 1) ||
                  (entry.additionalInfo && entry.additionalInfo !== entry.primaryRemittance)
                "
                class="mt-2.5 border-t border-border pt-2 text-[11px] text-ink-muted"
              >
                <div class="font-medium text-ink-secondary">Raw lines</div>
                <p
                  v-for="(line, idx) in firstTx?.remittance.unstructured ?? []"
                  :key="`u-${idx}`"
                  class="mt-0.5 break-words font-mono text-[11px]"
                >
                  {{ line }}
                </p>
                <p
                  v-if="entry.additionalInfo && entry.additionalInfo !== entry.primaryRemittance"
                  class="mt-0.5 break-words font-mono text-[11px]"
                >
                  {{ entry.additionalInfo }}
                </p>
              </div>
            </div>
          </section>

          <!-- Bank Transaction Code -->
          <section>
            <h2 class="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              Bank Transaction Code
            </h2>
            <dl class="mt-2 space-y-2">
              <div class="grid grid-cols-[76px_1fr] items-start gap-2">
                <dt class="text-ink-muted">Category</dt>
                <dd class="font-semibold text-ink">{{ entry.bkTxCd.label }}</dd>
              </div>
              <div v-if="entry.bkTxCd.isoCode" class="grid grid-cols-[76px_1fr] items-center gap-2">
                <dt class="text-ink-muted">ISO Code</dt>
                <dd class="font-mono text-[11px] font-medium text-ink">
                  {{ entry.bkTxCd.isoCode.replace(/\//g, ' / ') }}
                </dd>
              </div>
              <div
                v-if="entry.bkTxCd.proprietaryCode"
                class="grid grid-cols-[76px_1fr] items-center gap-2"
              >
                <dt class="text-ink-muted">Proprietary</dt>
                <dd class="font-mono text-[11px] text-ink">
                  {{ entry.bkTxCd.proprietaryCode
                  }}<template v-if="entry.bkTxCd.proprietaryIssuer">
                    ({{ entry.bkTxCd.proprietaryIssuer }})</template
                  >
                </dd>
              </div>
              <div v-if="entry.acctSvcrRef" class="grid grid-cols-[76px_1fr] items-center gap-2">
                <dt class="text-ink-muted">Bank Ref</dt>
                <dd class="flex items-center gap-1 font-mono text-[11px] font-medium text-ink">
                  <span class="truncate">{{ entry.acctSvcrRef }}</span>
                  <UiCopyButton
                    :value="entry.acctSvcrRef"
                    label="Copy bank reference"
                    class="size-5"
                  />
                </dd>
              </div>
              <div v-if="entry.uetr" class="grid grid-cols-[76px_1fr] items-center gap-2">
                <dt class="text-ink-muted">UETR</dt>
                <dd class="flex items-center gap-1 font-mono text-[11px] text-ink">
                  <span class="break-all">{{ entry.uetr }}</span>
                  <UiCopyButton :value="entry.uetr" label="Copy UETR" class="size-5" />
                </dd>
              </div>
            </dl>
          </section>

          <!-- Batch Breakdown Summary -->
          <section v-if="entry.txDetails.length > 1">
            <h2 class="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              Batch Breakdown ({{ entry.txDetails.length }} transactions)
            </h2>
            <ul class="mt-2 divide-y divide-border rounded-md border border-border">
              <li
                v-for="tx in entry.txDetails"
                :key="tx.id"
                class="flex items-start justify-between gap-2 px-3 py-2"
              >
                <div class="min-w-0">
                  <div class="truncate font-semibold text-ink">
                    {{ tx.counterparty?.name ?? 'Unknown party' }}
                  </div>
                  <div
                    v-if="tx.counterparty?.iban"
                    class="truncate font-mono text-[11px] text-ink-muted"
                  >
                    {{ displayIban(tx.counterparty.iban) }}
                  </div>
                  <div
                    v-if="tx.references.endToEndId"
                    class="truncate font-mono text-[10px] text-ink-muted"
                  >
                    {{ tx.references.endToEndId }}
                  </div>
                </div>
                <div class="shrink-0 font-mono font-semibold text-ink tabular-nums">
                  {{ displayChildAmount(tx.amount) }}
                </div>
              </li>
            </ul>
          </section>
        </div>

        <!-- ISO Refs Tab -->
        <div v-else-if="activeTab === 'refs'">
          <p v-if="isoRefsList.length === 0" class="text-ink-muted">
            No ISO 20022 transaction references present on this entry.
          </p>
          <dl v-else class="divide-y divide-border">
            <div v-for="row in isoRefsList" :key="row.label" class="py-2.5 first:pt-0">
              <dt class="text-[11px] font-medium text-ink-muted">{{ row.label }}</dt>
              <dd class="mt-0.5 flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="break-all font-mono text-xs font-medium text-ink">
                    {{ row.value }}
                  </div>
                  <div v-if="row.note" class="mt-0.5 text-[11px] text-ink-muted">
                    {{ row.note }}
                  </div>
                </div>
                <UiCopyButton :value="row.value" :label="`Copy ${row.label}`" class="size-6" />
              </dd>
            </div>
          </dl>
        </div>

        <!-- Raw XML Tab -->
        <RawXmlViewer v-else :raw-xml="entry.rawXml" />
      </div>
    </template>
  </div>
</template>

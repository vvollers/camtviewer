<script setup lang="ts">
import { ExternalLink, FileText, Pencil, Trash2, X } from '@lucide/vue';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import UiCopyButton from '@/components/ui/UiCopyButton.vue';
import { extractPdfDisplayName, formatMoneyEu, type CamtEntry } from '@/domain/camt053';
import { useTagsStore } from '@/stores/tags';
import { formatIsoDate } from '@/utils/date';

const props = defineProps<{
  open: boolean;
  entry: CamtEntry | undefined;
  pdfUrl: string;
}>();

const emit = defineEmits<{
  close: [];
}>();

const tagsStore = useTagsStore();
const editing = ref(false);
const draftUrl = ref('');
const errorMsg = ref('');
const editInputRef = ref<HTMLInputElement | null>(null);
const closeBtnRef = ref<HTMLButtonElement | null>(null);

const displayName = computed(() => (props.pdfUrl ? extractPdfDisplayName(props.pdfUrl) : 'PDF'));

const entrySummary = computed(() => {
  if (!props.entry) return '';
  const parts: string[] = [];
  if (props.entry.bookingDate) parts.push(formatIsoDate(props.entry.bookingDate));
  if (props.entry.counterparty?.name) parts.push(props.entry.counterparty.name);
  parts.push(formatMoneyEu(props.entry.amount, { showSign: 'always', showCurrency: true }));
  return parts.join(' · ');
});

function startEditing(): void {
  editing.value = true;
  draftUrl.value = props.pdfUrl;
  errorMsg.value = '';
  nextTick(() => {
    editInputRef.value?.focus();
    editInputRef.value?.select();
  });
}

function cancelEditing(): void {
  editing.value = false;
  errorMsg.value = '';
}

function saveEditedUrl(): void {
  if (!props.entry) return;
  const result = tagsStore.setPdfLink(props.entry.fingerprint, draftUrl.value);
  if (!result.ok) {
    errorMsg.value = result.error;
    return;
  }
  editing.value = false;
  errorMsg.value = '';
}

function handleRemove(): void {
  if (!props.entry) return;
  tagsStore.removePdfLink(props.entry.fingerprint);
  emit('close');
}

function onKeyDown(event: KeyboardEvent): void {
  if (!props.open) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    if (editing.value) {
      cancelEditing();
    } else {
      emit('close');
    }
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      editing.value = false;
      errorMsg.value = '';
      window.addEventListener('keydown', onKeyDown, true);
      nextTick(() => closeBtnRef.value?.focus());
    } else {
      window.removeEventListener('keydown', onKeyDown, true);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown, true);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && entry && pdfUrl"
      role="dialog"
      aria-modal="true"
      :aria-label="`Linked PDF: ${displayName}`"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-6"
      @click.self="emit('close')"
    >
      <div
        class="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border-strong bg-surface shadow-2xl"
      >
        <!-- Modal Header -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2.5"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <span
              class="flex size-8 shrink-0 items-center justify-center rounded-lg border border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-700/70 dark:bg-teal-950/70 dark:text-teal-300"
              aria-hidden="true"
            >
              <FileText class="size-4" :stroke-width="1.75" />
            </span>
            <div class="min-w-0">
              <h2 class="truncate text-sm font-semibold text-ink">{{ displayName }}</h2>
              <p class="truncate font-mono text-[11px] text-ink-muted tabular-nums">
                {{ entrySummary }}
              </p>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              class="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink cursor-pointer"
              @click="editing ? cancelEditing() : startEditing()"
            >
              <Pencil class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
              <span>{{ editing ? 'Cancel Edit' : 'Edit Link' }}</span>
            </button>

            <a
              :href="pdfUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink"
            >
              <ExternalLink class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
              <span>Open in New Tab</span>
            </a>

            <button
              type="button"
              aria-label="Remove PDF link"
              title="Remove PDF link from this record"
              class="inline-flex size-8 items-center justify-center rounded-md border border-border-strong bg-surface text-ink-muted transition-colors hover:border-danger-border hover:bg-danger-soft hover:text-danger cursor-pointer"
              @click="handleRemove"
            >
              <Trash2 class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
            </button>

            <button
              ref="closeBtnRef"
              type="button"
              aria-label="Close PDF viewer"
              title="Close (Esc)"
              class="inline-flex size-8 items-center justify-center rounded-md border border-border-strong bg-surface text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink cursor-pointer"
              @click="emit('close')"
            >
              <X class="size-4" :stroke-width="1.75" aria-hidden="true" />
            </button>
          </div>
        </div>

        <!-- Inline Edit URL Bar -->
        <form
          v-if="editing"
          class="border-b border-border bg-surface-subtle/60 px-4 py-2.5"
          @submit.prevent="saveEditedUrl"
        >
          <div class="flex flex-wrap items-center gap-2">
            <input
              ref="editInputRef"
              v-model="draftUrl"
              type="url"
              aria-label="External PDF URL"
              placeholder="https://example.com/invoice.pdf"
              class="h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              class="inline-flex h-8 items-center rounded-md bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover dark:text-slate-950 cursor-pointer"
            >
              Save URL
            </button>
          </div>
          <p v-if="errorMsg" class="mt-1 text-[11px] font-medium text-danger" role="alert">
            {{ errorMsg }}
          </p>
        </form>

        <!-- Embedded PDF Viewport -->
        <div class="relative min-h-0 flex-1 bg-surface-subtle">
          <iframe
            :key="pdfUrl"
            :src="pdfUrl"
            :title="`PDF preview: ${displayName}`"
            referrerpolicy="no-referrer"
            class="h-full w-full border-0"
          />
        </div>

        <!-- Subtle Footer with URL + Fallback Notice -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-subtle/50 px-4 py-1.5 text-[11px] text-ink-muted"
        >
          <div class="flex min-w-0 items-center gap-1.5">
            <span class="truncate font-mono" :title="pdfUrl">{{ pdfUrl }}</span>
            <UiCopyButton :value="pdfUrl" label="PDF URL" />
          </div>
          <span class="shrink-0">
            Blocked by remote host or requires sign-in? Use
            <a
              :href="pdfUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="font-medium text-accent underline-offset-2 hover:underline"
            >
              Open in New Tab
            </a>
            .
          </span>
        </div>
      </div>
    </div>
  </Teleport>
</template>

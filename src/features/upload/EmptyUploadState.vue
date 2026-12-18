<script setup lang="ts">
import { FileCode2, ShieldCheck, Sparkles, Upload } from '@lucide/vue';
import { useDropZone } from '@vueuse/core';
import { ref } from 'vue';
import UiBadge from '@/components/ui/UiBadge.vue';
import UiButton from '@/components/ui/UiButton.vue';

defineProps<{
  isParsing: boolean;
}>();

const emit = defineEmits<{
  filesSelected: [files: File[]];
  loadSample: [];
}>();

const dropZoneRef = ref<HTMLElement | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

const { isOverDropZone } = useDropZone(dropZoneRef, {
  onDrop(droppedFiles) {
    if (droppedFiles && droppedFiles.length > 0) {
      emit('filesSelected', droppedFiles);
    }
  },
});

function triggerFilePicker(): void {
  fileInputRef.value?.click();
}

function handleFileInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    emit('filesSelected', Array.from(input.files));
    input.value = '';
  }
}
</script>

<template>
  <section
    class="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-10"
  >
    <div
      ref="dropZoneRef"
      :class="[
        'w-full rounded-lg border-2 border-dashed bg-surface p-8 text-center transition-colors duration-150 sm:p-10',
        isOverDropZone
          ? 'border-accent bg-accent-soft/50'
          : 'border-border-strong hover:border-accent/60',
      ]"
    >
      <div class="mx-auto flex size-12 items-center justify-center rounded-lg bg-surface-subtle">
        <FileCode2 class="size-6 text-accent" :stroke-width="1.75" aria-hidden="true" />
      </div>

      <h1 class="mt-4 text-xl font-semibold tracking-tight text-ink">
        Inspect ISO 20022 CAMT.053 Statements
      </h1>

      <p class="mx-auto mt-2 max-w-[56ch] text-sm leading-6 text-ink-secondary">
        Drop one or more <span class="font-mono text-xs text-ink">.xml</span> bank statement files
        here to reconcile balances, inspect batch payouts, filter transactions, and visualize
        cashflow — completely offline in your browser.
      </p>

      <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
        <UiButton variant="primary" size="md" :disabled="isParsing" @click="triggerFilePicker">
          <Upload class="size-4" :stroke-width="1.75" aria-hidden="true" />
          {{ isParsing ? 'Parsing XML…' : 'Load CAMT.053 XML Files' }}
        </UiButton>

        <UiButton variant="secondary" size="md" :disabled="isParsing" @click="emit('loadSample')">
          <Sparkles class="size-4 text-accent" :stroke-width="1.75" aria-hidden="true" />
          Load Sample Statement
        </UiButton>
      </div>

      <input
        ref="fileInputRef"
        type="file"
        accept=".xml,text/xml,application/xml"
        multiple
        class="sr-only"
        aria-label="Upload CAMT.053 XML files"
        @change="handleFileInput"
      />

      <div
        class="mt-8 grid grid-cols-1 gap-4 border-t border-border pt-6 text-left text-xs sm:grid-cols-3"
      >
        <div>
          <div class="font-semibold text-ink">Schema Coverage</div>
          <p class="mt-1 font-mono text-ink-muted">camt.053.001.02 – 001.10</p>
          <p class="mt-0.5 text-ink-muted">Multi-&lt;Stmt&gt;, batches, reversals, ISO-8859-1</p>
        </div>

        <div>
          <div class="font-semibold text-ink">Exact Money Math</div>
          <p class="mt-1 font-mono text-ink-muted tabular-nums">1.234,56 EUR · YYYY-MM-DD</p>
          <p class="mt-0.5 text-ink-muted">BigInt decimal precision &amp; OPBD→CLBD check</p>
        </div>

        <div>
          <div class="flex items-center gap-1.5 font-semibold text-ink">
            <ShieldCheck class="size-3.5 text-credit" :stroke-width="1.75" aria-hidden="true" />
            Privacy-First Local
          </div>
          <p class="mt-1 text-ink-muted">
            100% client-side. Memory-only by default with explicit opt-in IndexedDB save.
          </p>
        </div>
      </div>

      <div class="mt-5 flex flex-wrap items-center justify-center gap-2">
        <UiBadge tone="credit">
          <ShieldCheck class="size-3" :stroke-width="2" aria-hidden="true" />
          Local-only · No upload
        </UiBadge>
        <UiBadge tone="neutral">German DK &amp; Dutch ABN AMRO SEPA tags</UiBadge>
        <UiBadge tone="neutral">Excel / CSV &amp; Integrated Charts</UiBadge>
      </div>
    </div>
  </section>
</template>

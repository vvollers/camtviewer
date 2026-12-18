<script setup lang="ts">
import { ShieldCheck } from '@lucide/vue';

const supportedVersions = 'camt.053.001.02 – camt.053.001.10';
</script>

<template>
  <main class="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-12">
    <section class="rounded-lg border border-border bg-surface p-6 sm:p-8">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-xl font-semibold tracking-tight text-ink">CAMT.053 Statement Viewer</h1>
        <span
          class="inline-flex items-center gap-1.5 rounded-full border border-credit-border bg-credit-soft px-3 py-1 text-xs font-medium text-credit"
        >
          <ShieldCheck class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          Local-only · No upload
        </span>
      </div>

      <p class="mt-3 max-w-[68ch] text-sm leading-6 text-ink-secondary">
        Workspace initialized for ISO 20022 bank statement inspection ({{ supportedVersions }}). All
        XML parsing runs strictly inside your browser.
      </p>

      <dl class="mt-6 grid grid-cols-1 gap-4 border-t border-border pt-5 text-xs sm:grid-cols-3">
        <div>
          <dt class="font-medium text-ink-muted">Runtime</dt>
          <dd class="mt-1 font-mono text-ink">Vue 3 · TS · Pinia</dd>
        </div>
        <div>
          <dt class="font-medium text-ink-muted">Styling</dt>
          <dd class="mt-1 font-mono text-ink">Tailwind CSS v4</dd>
        </div>
        <div>
          <dt class="font-medium text-ink-muted">Processing</dt>
          <dd class="mt-1 font-mono text-ink">100% Client-side</dd>
        </div>
      </dl>
    </section>
  </main>
</template>

<script setup lang="ts">
import { EyeOff } from '@lucide/vue';
import { computed } from 'vue';
import UiCopyButton from '@/components/ui/UiCopyButton.vue';

const props = defineProps<{
  rawXml: string;
  privacyMode: boolean;
}>();

function prettyFormatXml(xml: string): string {
  const trimmed = xml.trim();
  if (!trimmed) return '';
  // Split between adjacent tags safely without modifying text content
  const normalized = trimmed.replace(/>\s*</g, '>\n<');
  const lines = normalized.split('\n');
  let indent = 0;
  const formatted: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('</')) {
      indent = Math.max(0, indent - 1);
    }

    formatted.push(`${'  '.repeat(indent)}${line}`);

    const isOpeningTag =
      line.startsWith('<') &&
      !line.startsWith('</') &&
      !line.startsWith('<?') &&
      !line.startsWith('<!') &&
      !line.endsWith('/>') &&
      !line.includes('</');

    if (isOpeningTag) {
      indent += 1;
    }
  }

  return formatted.join('\n');
}

const prettyXml = computed(() => prettyFormatXml(props.rawXml));
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center justify-between gap-2">
      <span class="text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
        Raw &lt;Ntry&gt; XML
      </span>
      <UiCopyButton v-if="!privacyMode && prettyXml" :value="prettyXml" label="Copy raw Ntry XML" />
    </div>

    <div
      v-if="privacyMode"
      class="flex flex-col items-center justify-center rounded-md border border-warning-border bg-warning-soft/60 px-4 py-8 text-center text-xs text-ink-secondary"
    >
      <EyeOff class="mb-2 size-5 text-warning" :stroke-width="1.75" aria-hidden="true" />
      <p class="font-medium text-ink">Raw XML hidden in Redact Mode</p>
      <p class="mt-1 text-ink-muted">Disable Redact Mode in the top bar to inspect raw XML.</p>
    </div>

    <pre
      v-else
      class="max-h-[520px] overflow-auto rounded-md border border-border bg-surface-subtle/70 p-3 font-mono text-[11px] leading-relaxed text-ink-secondary select-text"
    ><code>{{ prettyXml }}</code></pre>
  </div>
</template>

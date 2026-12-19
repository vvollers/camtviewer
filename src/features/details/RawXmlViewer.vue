<script setup lang="ts">
import { computed } from 'vue';
import UiCopyButton from '@/components/ui/UiCopyButton.vue';

const props = defineProps<{
  rawXml: string;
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
      <UiCopyButton v-if="prettyXml" :value="prettyXml" label="Copy raw Ntry XML" />
    </div>

    <pre
      class="max-h-[520px] overflow-auto rounded-md border border-border bg-surface-subtle/70 p-3 font-mono text-[11px] leading-relaxed text-ink-secondary select-text"
    ><code>{{ prettyXml }}</code></pre>
  </div>
</template>

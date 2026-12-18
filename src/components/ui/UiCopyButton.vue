<script setup lang="ts">
import { Check, Copy } from '@lucide/vue';
import { ref } from 'vue';
import { cn } from '@/utils/cn';

const props = withDefaults(
  defineProps<{
    value: string;
    label?: string;
    disabled?: boolean;
    class?: string;
  }>(),
  {
    label: 'Copy to clipboard',
    disabled: false,
    class: undefined,
  },
);

const copied = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

async function handleCopy(): Promise<void> {
  if (props.disabled || !props.value) return;
  try {
    await navigator.clipboard.writeText(props.value);
    copied.value = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      copied.value = false;
    }, 1600);
  } catch {
    // Ignore clipboard rejection in non-secure contexts
  }
}
</script>

<template>
  <button
    type="button"
    :disabled="disabled"
    :aria-label="copied ? 'Copied' : label"
    :title="copied ? 'Copied' : label"
    :class="
      cn(
        'inline-flex size-6 shrink-0 items-center justify-center rounded border border-transparent text-ink-muted transition-colors duration-150 cursor-pointer',
        'hover:border-border hover:bg-surface-subtle hover:text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
        'disabled:pointer-events-none disabled:opacity-40',
        copied && 'text-credit',
        props.class,
      )
    "
    @click.stop="handleCopy"
  >
    <Check v-if="copied" class="size-3.5" :stroke-width="2" aria-hidden="true" />
    <Copy v-else class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { cn } from '@/utils/cn';

const props = withDefaults(
  defineProps<{
    pressed: boolean;
    label: string;
    valueText?: string;
    disabled?: boolean;
    tone?: 'default' | 'accent' | 'warning';
    class?: string;
  }>(),
  {
    valueText: undefined,
    disabled: false,
    tone: 'default',
    class: undefined,
  },
);

const emit = defineEmits<{ toggle: [] }>();

const activeClasses: Record<'default' | 'accent' | 'warning', string> = {
  default: 'bg-accent-soft text-accent border-accent/40',
  accent: 'bg-accent-soft text-accent border-accent/40',
  warning: 'bg-warning-soft text-warning border-warning-border',
};
</script>

<template>
  <button
    type="button"
    :aria-pressed="pressed"
    :disabled="disabled"
    :class="
      cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 select-none cursor-pointer',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        'disabled:pointer-events-none disabled:opacity-50',
        pressed
          ? activeClasses[tone]
          : 'bg-surface text-ink-secondary border-border-strong hover:bg-surface-subtle hover:text-ink',
        props.class,
      )
    "
    @click="emit('toggle')"
  >
    <slot name="icon" />
    <span
      >{{ label }}<template v-if="valueText">: {{ valueText }}</template></span
    >
  </button>
</template>

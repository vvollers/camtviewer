<script setup lang="ts">
import { computed } from 'vue';
import { cn } from '@/utils/cn';

export type BadgeTone = 'neutral' | 'accent' | 'credit' | 'warning' | 'danger';

const props = withDefaults(
  defineProps<{
    tone?: BadgeTone;
    pill?: boolean;
    class?: string;
  }>(),
  {
    tone: 'neutral',
    pill: true,
    class: undefined,
  },
);

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-surface-subtle text-ink-secondary border-border',
  accent: 'bg-accent-soft text-accent border-accent/30',
  credit: 'bg-credit-soft text-credit border-credit-border',
  warning: 'bg-warning-soft text-warning border-warning-border',
  danger: 'bg-danger-soft text-danger border-danger-border',
};

const classes = computed(() =>
  cn(
    'inline-flex shrink-0 items-center gap-1 border px-2 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap',
    props.pill ? 'rounded-full' : 'rounded-md',
    toneClasses[props.tone],
    props.class,
  ),
);
</script>

<template>
  <span :class="classes">
    <slot />
  </span>
</template>

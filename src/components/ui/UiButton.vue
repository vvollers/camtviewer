<script setup lang="ts">
import { computed } from 'vue';
import { cn } from '@/utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'xs' | 'sm' | 'md';

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant;
    size?: ButtonSize;
    type?: 'button' | 'submit' | 'reset';
    disabled?: boolean;
    active?: boolean;
    class?: string;
  }>(),
  {
    variant: 'secondary',
    size: 'sm',
    type: 'button',
    disabled: false,
    active: false,
    class: undefined,
  },
);

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-white dark:text-slate-950 border-transparent hover:bg-accent-hover active:opacity-95 shadow-xs',
  secondary:
    'bg-surface text-ink border-border-strong hover:bg-surface-subtle active:bg-surface-hover',
  ghost:
    'bg-transparent text-ink-secondary border-transparent hover:bg-surface-subtle hover:text-ink',
  danger: 'bg-surface text-danger border-danger-border hover:bg-danger-soft active:opacity-95',
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: 'h-7 px-2 text-xs gap-1',
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
};

const classes = computed(() =>
  cn(
    'inline-flex shrink-0 items-center justify-center rounded-md border font-medium whitespace-nowrap transition-colors duration-150 select-none cursor-pointer',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    'disabled:pointer-events-none disabled:opacity-50',
    variantClasses[props.variant],
    sizeClasses[props.size],
    props.active && props.variant !== 'primary' && 'bg-accent-soft text-accent border-accent/40',
    props.class,
  ),
);
</script>

<template>
  <button :type="type" :disabled="disabled" :class="classes">
    <slot />
  </button>
</template>

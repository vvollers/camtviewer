<script setup lang="ts">
import { AlertCircle, AlertTriangle, Info, X } from '@lucide/vue';
import { computed } from 'vue';
import { cn } from '@/utils/cn';

export type BannerTone = 'info' | 'warning' | 'danger';

const props = withDefaults(
  defineProps<{
    tone?: BannerTone;
    title: string;
    dismissible?: boolean;
    class?: string;
  }>(),
  {
    tone: 'info',
    dismissible: false,
    class: undefined,
  },
);

const emit = defineEmits<{ dismiss: [] }>();

const toneClasses: Record<BannerTone, string> = {
  info: 'bg-accent-soft/70 border-accent/30 text-ink',
  warning: 'bg-warning-soft border-warning-border text-ink',
  danger: 'bg-danger-soft border-danger-border text-ink',
};

const iconToneClasses: Record<BannerTone, string> = {
  info: 'text-accent',
  warning: 'text-warning',
  danger: 'text-danger',
};

const iconComponent = computed(() => {
  if (props.tone === 'danger') return AlertCircle;
  if (props.tone === 'warning') return AlertTriangle;
  return Info;
});
</script>

<template>
  <div
    :role="tone === 'danger' ? 'alert' : 'status'"
    :class="
      cn(
        'flex items-start gap-2.5 border-b px-4 py-2.5 text-xs leading-5',
        toneClasses[tone],
        props.class,
      )
    "
  >
    <component
      :is="iconComponent"
      :class="cn('mt-0.5 size-4 shrink-0', iconToneClasses[tone])"
      :stroke-width="1.75"
      aria-hidden="true"
    />
    <div class="min-w-0 flex-1">
      <div class="font-semibold text-ink">{{ title }}</div>
      <div v-if="$slots.default" class="mt-0.5 text-ink-secondary">
        <slot />
      </div>
    </div>
    <button
      v-if="dismissible"
      type="button"
      aria-label="Dismiss message"
      class="inline-flex size-6 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-surface/60 hover:text-ink cursor-pointer"
      @click="emit('dismiss')"
    >
      <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue';
import { cn } from '@/utils/cn';

const props = withDefaults(
  defineProps<{
    open: boolean;
    ariaLabel: string;
    class?: string;
  }>(),
  {
    class: undefined,
  },
);

const emit = defineEmits<{ close: [] }>();

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.open) {
    event.stopPropagation();
    emit('close');
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (typeof window === 'undefined') return;
    if (isOpen) {
      window.addEventListener('keydown', onKeyDown);
    } else {
      window.removeEventListener('keydown', onKeyDown);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeyDown);
  }
});
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex justify-end">
      <div
        class="fixed inset-0 bg-slate-950/35 transition-opacity"
        aria-hidden="true"
        @click="emit('close')"
      />
      <aside
        role="dialog"
        aria-modal="true"
        :aria-label="ariaLabel"
        :class="
          cn(
            'relative z-10 flex h-full w-full max-w-[380px] flex-col border-l border-border-strong bg-surface shadow-xl',
            props.class,
          )
        "
      >
        <slot />
      </aside>
    </div>
  </Teleport>
</template>

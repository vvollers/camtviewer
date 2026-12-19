<script setup lang="ts">
import { X } from '@lucide/vue';
import { computed } from 'vue';
import type { TagDefinition } from '@/utils/tagStorage';
import { TAG_COLOR_STYLES } from './tagColors';

const props = withDefaults(
  defineProps<{
    tag: TagDefinition;
    removable?: boolean;
    compact?: boolean;
  }>(),
  {
    removable: false,
    compact: false,
  },
);

const emit = defineEmits<{
  remove: [tagId: string];
}>();

const colorStyle = computed(() => TAG_COLOR_STYLES[props.tag.color] ?? TAG_COLOR_STYLES.blue);
</script>

<template>
  <span
    :class="[
      'inline-flex max-w-full items-center gap-1 rounded-full border font-medium leading-none',
      compact ? 'h-5 px-2 text-[11px]' : 'h-6 px-2.5 text-xs',
      colorStyle.pill,
    ]"
  >
    <span :class="['size-1.5 shrink-0 rounded-full', colorStyle.dot]" aria-hidden="true" />
    <span class="truncate">{{ tag.name }}</span>
    <button
      v-if="removable"
      type="button"
      :aria-label="`Remove tag ${tag.name}`"
      class="-mr-1 inline-flex size-4 shrink-0 items-center justify-center rounded-full opacity-75 transition-opacity hover:opacity-100 cursor-pointer"
      @click.stop="emit('remove', tag.id)"
    >
      <X class="size-2.5" :stroke-width="2.25" aria-hidden="true" />
    </button>
  </span>
</template>

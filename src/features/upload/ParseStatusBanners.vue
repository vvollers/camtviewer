<script setup lang="ts">
import { ChevronDown, ChevronRight } from '@lucide/vue';
import { ref } from 'vue';
import UiBanner from '@/components/ui/UiBanner.vue';
import type { ParseWarning } from '@/domain/camt053';
import type { ParseErrorItem } from '@/stores/statements';

defineProps<{
  errors: readonly ParseErrorItem[];
  warnings: readonly ParseWarning[];
  summaryMismatches: readonly string[];
}>();

const emit = defineEmits<{ dismissErrors: [] }>();
const warningsExpanded = ref(false);
</script>

<template>
  <div v-if="errors.length > 0 || warnings.length > 0 || summaryMismatches.length > 0">
    <UiBanner
      v-if="errors.length > 0"
      tone="danger"
      :title="
        errors.length === 1
          ? `Could not parse ${errors[0]!.fileName}`
          : `Could not parse ${errors.length} XML files`
      "
      dismissible
      @dismiss="emit('dismissErrors')"
    >
      <ul class="space-y-0.5">
        <li v-for="err in errors" :key="err.id">
          <span class="font-mono font-medium text-ink">{{ err.fileName }}:</span>
          {{ err.message }}
        </li>
      </ul>
    </UiBanner>

    <UiBanner
      v-if="warnings.length > 0 || summaryMismatches.length > 0"
      tone="warning"
      :title="`${warnings.length + summaryMismatches.length} non-fatal statement notice${warnings.length + summaryMismatches.length === 1 ? '' : 's'}`"
    >
      <button
        type="button"
        class="inline-flex items-center gap-1 font-medium text-warning hover:underline cursor-pointer"
        :aria-expanded="warningsExpanded"
        @click="warningsExpanded = !warningsExpanded"
      >
        <ChevronDown v-if="warningsExpanded" class="size-3.5" :stroke-width="1.75" />
        <ChevronRight v-else class="size-3.5" :stroke-width="1.75" />
        {{ warningsExpanded ? 'Hide details' : 'Show details' }}
      </button>

      <ul v-if="warningsExpanded" class="mt-1.5 list-disc space-y-0.5 pl-4 text-ink-secondary">
        <li v-for="(warn, idx) in warnings" :key="`w-${idx}`">
          <span class="font-mono text-[11px] text-ink">{{ warn.code }}</span> — {{ warn.message }}
        </li>
        <li v-for="(msg, idx) in summaryMismatches" :key="`s-${idx}`">
          {{ msg }}
        </li>
      </ul>
    </UiBanner>
  </div>
</template>

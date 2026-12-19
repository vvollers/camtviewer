<script setup lang="ts">
import {
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Layers,
  PanelLeft,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from '@lucide/vue';
import { onClickOutside } from '@vueuse/core';
import { ref } from 'vue';
import UiButton from '@/components/ui/UiButton.vue';
import { CHART_PRESETS } from './chartPresets';
import type { ChartPresetId, GroupPresetId, QuickFilterPill } from './types';

export interface PillCounts {
  all: number;
  credits: number;
  debits: number;
  batches: number;
  reversals: number;
  pending: number;
  pdf: number;
}

defineProps<{
  quickFilter: string;
  activePill: QuickFilterPill;
  pillCounts: PillCounts;
  groupPreset: GroupPresetId;
  floatingFilters: boolean;
  advancedFilter: boolean;
  findOpen: boolean;
  findText: string;
  findMatchLabel: string;
  hasActiveFilters: boolean;
  tagRailOpen: boolean;
  activeTagFilterCount: number;
  filteredCount: number;
}>();

const emit = defineEmits<{
  'update:quickFilter': [value: string];
  'update:findText': [value: string];
  selectPill: [pill: QuickFilterPill];
  selectGroupPreset: [preset: GroupPresetId];
  expandAllGroups: [];
  collapseAllGroups: [];
  toggleTagRail: [];
  openTagFiltered: [];
  toggleFloatingFilters: [];
  toggleAdvancedFilter: [];
  toggleFind: [];
  findNext: [];
  findPrevious: [];
  openChart: [preset: ChartPresetId];
  exportExcel: [];
  exportCsv: [];
  clearAllFilters: [];
  resetView: [];
}>();

const quickInputRef = ref<HTMLInputElement | null>(null);
const findInputRef = ref<HTMLInputElement | null>(null);

const groupMenuOpen = ref(false);
const chartMenuOpen = ref(false);
const groupMenuRef = ref<HTMLElement | null>(null);
const chartMenuRef = ref<HTMLElement | null>(null);

onClickOutside(groupMenuRef, () => {
  groupMenuOpen.value = false;
});
onClickOutside(chartMenuRef, () => {
  chartMenuOpen.value = false;
});

const groupOptions: ReadonlyArray<{ id: GroupPresetId; label: string }> = [
  { id: 'flat', label: 'Flat (No grouping)' },
  { id: 'month', label: 'Month (YYYY-MM)' },
  { id: 'year-month', label: 'Year → Month' },
  { id: 'counterparty', label: 'Counterparty' },
  { id: 'category', label: 'Category (BkTxCd)' },
  { id: 'tags', label: 'Tags' },
  { id: 'direction', label: 'Direction (Credit / Debit)' },
];

function groupLabel(preset: GroupPresetId): string {
  if (preset === 'flat') return 'Group by…';
  return `Group: ${groupOptions.find((g) => g.id === preset)?.label.split(' ')[0] ?? preset}`;
}

function focusQuickFilter(): void {
  quickInputRef.value?.focus();
  quickInputRef.value?.select();
}

function focusFindInput(): void {
  findInputRef.value?.focus();
  findInputRef.value?.select();
}

defineExpose({ focusQuickFilter, focusFindInput });
</script>

<template>
  <div class="border-b border-border bg-surface px-4 py-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <!-- Left: Tag Rail Toggle + Quick Filter + Pills -->
      <div class="flex flex-wrap items-center gap-2">
        <UiButton
          variant="secondary"
          size="xs"
          :active="tagRailOpen || activeTagFilterCount > 0"
          :aria-pressed="tagRailOpen"
          title="Toggle Tags sidebar (Shift+T)"
          @click="emit('toggleTagRail')"
        >
          <PanelLeft class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          <span>Tags</span>
          <span
            v-if="activeTagFilterCount > 0"
            class="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-semibold text-white dark:text-slate-950"
          >
            {{ activeTagFilterCount }}
          </span>
        </UiButton>

        <div class="relative flex items-center">
          <Search
            class="pointer-events-none absolute left-2.5 size-3.5 text-ink-muted"
            :stroke-width="1.75"
            aria-hidden="true"
          />
          <input
            ref="quickInputRef"
            :value="quickFilter"
            type="search"
            aria-label="Quick filter transactions across visible and hidden ISO fields"
            placeholder="Search counterparty, IBAN, ref…"
            class="h-8 w-44 rounded-md border border-border-strong bg-surface pr-7 pl-7 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none xl:w-52"
            @input="emit('update:quickFilter', ($event.target as HTMLInputElement).value)"
          />
          <button
            v-if="quickFilter"
            type="button"
            aria-label="Clear quick filter"
            class="absolute right-1.5 inline-flex size-5 items-center justify-center rounded text-ink-muted hover:text-ink cursor-pointer"
            @click="emit('update:quickFilter', '')"
          >
            <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          </button>
          <kbd
            v-else
            class="pointer-events-none absolute right-2 rounded border border-border bg-surface-subtle px-1 font-mono text-[10px] text-ink-muted"
          >
            /
          </kbd>
        </div>

        <!-- One-Click Filter Pills -->
        <div
          role="group"
          aria-label="Quick transaction filters"
          class="flex flex-wrap items-center gap-1"
        >
          <button
            type="button"
            :aria-pressed="activePill === 'all'"
            :class="[
              'h-7 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer tabular-nums',
              activePill === 'all'
                ? 'bg-accent text-white dark:text-slate-950'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
            ]"
            @click="emit('selectPill', 'all')"
          >
            All ({{ pillCounts.all }})
          </button>
          <button
            type="button"
            :aria-pressed="activePill === 'credits'"
            :class="[
              'h-7 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer tabular-nums',
              activePill === 'credits'
                ? 'bg-accent text-white dark:text-slate-950'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
            ]"
            @click="emit('selectPill', 'credits')"
          >
            Credits
          </button>
          <button
            type="button"
            :aria-pressed="activePill === 'debits'"
            :class="[
              'h-7 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer tabular-nums',
              activePill === 'debits'
                ? 'bg-accent text-white dark:text-slate-950'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
            ]"
            @click="emit('selectPill', 'debits')"
          >
            Debits
          </button>
          <button
            v-if="pillCounts.batches > 0"
            type="button"
            :aria-pressed="activePill === 'batches'"
            :class="[
              'h-7 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer tabular-nums',
              activePill === 'batches'
                ? 'bg-accent text-white dark:text-slate-950'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
            ]"
            @click="emit('selectPill', 'batches')"
          >
            Batches
          </button>
          <button
            v-if="pillCounts.reversals > 0"
            type="button"
            :aria-pressed="activePill === 'reversals'"
            :class="[
              'h-7 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer tabular-nums',
              activePill === 'reversals'
                ? 'bg-accent text-white dark:text-slate-950'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
            ]"
            @click="emit('selectPill', 'reversals')"
          >
            Reversals
          </button>
          <button
            v-if="pillCounts.pending > 0"
            type="button"
            :aria-pressed="activePill === 'pending'"
            :class="[
              'h-7 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer tabular-nums',
              activePill === 'pending'
                ? 'bg-accent text-white dark:text-slate-950'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
            ]"
            @click="emit('selectPill', 'pending')"
          >
            Pending
          </button>
          <button
            v-if="pillCounts.pdf > 0"
            type="button"
            :aria-pressed="activePill === 'pdf'"
            :class="[
              'h-7 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer tabular-nums',
              activePill === 'pdf'
                ? 'bg-accent text-white dark:text-slate-950'
                : 'text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/60',
            ]"
            @click="emit('selectPill', 'pdf')"
          >
            PDF ({{ pillCounts.pdf }})
          </button>
        </div>

        <UiButton
          v-if="hasActiveFilters"
          variant="ghost"
          size="xs"
          @click="emit('clearAllFilters')"
        >
          <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          Clear filters
        </UiButton>
      </div>

      <!-- Right: Tag Filtered, Find, Filter Modes, Group By, Charts, Export -->
      <div class="flex flex-wrap items-center gap-1.5">
        <UiButton
          variant="secondary"
          size="xs"
          :disabled="filteredCount === 0"
          :title="
            hasActiveFilters
              ? `Add or remove tags on all ${filteredCount} filtered records (T)`
              : 'Open Tag Command Palette (T)'
          "
          @click="emit('openTagFiltered')"
        >
          <Tag class="size-3.5 text-accent" :stroke-width="1.75" aria-hidden="true" />
          <span class="tabular-nums">
            {{ hasActiveFilters ? `Tag ${filteredCount} filtered` : 'Tag' }}
          </span>
          <kbd
            class="hidden rounded border border-border bg-surface-subtle px-1 font-mono text-[10px] text-ink-muted xl:inline"
          >
            T
          </kbd>
        </UiButton>
        <UiButton
          variant="secondary"
          size="xs"
          :active="findOpen"
          title="Highlight matches in grid (Ctrl+F)"
          @click="emit('toggleFind')"
        >
          <Search class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          <span>Find</span>
        </UiButton>

        <UiButton
          variant="secondary"
          size="xs"
          :active="floatingFilters"
          title="Toggle inline column floating filters"
          @click="emit('toggleFloatingFilters')"
        >
          <Filter class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          <span class="hidden sm:inline">Col Filters</span>
        </UiButton>

        <UiButton
          variant="secondary"
          size="xs"
          :active="advancedFilter"
          title="Toggle visual Advanced Filter query bar & builder"
          @click="emit('toggleAdvancedFilter')"
        >
          <SlidersHorizontal class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          <span class="hidden md:inline">Advanced</span>
        </UiButton>

        <!-- Group By dropdown -->
        <div ref="groupMenuRef" class="relative">
          <UiButton
            variant="secondary"
            size="xs"
            :active="groupPreset !== 'flat'"
            :aria-expanded="groupMenuOpen"
            aria-haspopup="menu"
            @click="groupMenuOpen = !groupMenuOpen"
          >
            <Layers class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
            <span>{{ groupLabel(groupPreset) }}</span>
            <ChevronDown class="size-3 text-ink-muted" :stroke-width="1.75" aria-hidden="true" />
          </UiButton>

          <div
            v-if="groupMenuOpen"
            role="menu"
            aria-label="Row grouping presets"
            class="absolute right-0 z-40 mt-1 w-52 rounded-lg border border-border-strong bg-surface p-1 shadow-lg"
          >
            <button
              v-for="opt in groupOptions"
              :key="opt.id"
              type="button"
              role="menuitemradio"
              :aria-checked="groupPreset === opt.id"
              :class="[
                'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs cursor-pointer',
                groupPreset === opt.id
                  ? 'bg-accent-soft font-semibold text-accent'
                  : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
              ]"
              @click="
                emit('selectGroupPreset', opt.id);
                groupMenuOpen = false;
              "
            >
              <span>{{ opt.label }}</span>
            </button>
            <div v-if="groupPreset !== 'flat'" class="mt-1 flex gap-1 border-t border-border pt-1">
              <button
                type="button"
                class="flex-1 rounded px-2 py-1 text-center text-[11px] font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink cursor-pointer"
                @click="
                  emit('expandAllGroups');
                  groupMenuOpen = false;
                "
              >
                Expand all
              </button>
              <button
                type="button"
                class="flex-1 rounded px-2 py-1 text-center text-[11px] font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink cursor-pointer"
                @click="
                  emit('collapseAllGroups');
                  groupMenuOpen = false;
                "
              >
                Collapse all
              </button>
            </div>
          </div>
        </div>

        <!-- Charts dropdown -->
        <div ref="chartMenuRef" class="relative">
          <UiButton
            variant="secondary"
            size="xs"
            title="Open Integrated Chart"
            :aria-expanded="chartMenuOpen"
            aria-haspopup="menu"
            @click="chartMenuOpen = !chartMenuOpen"
          >
            <BarChart3 class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
            <span>Charts</span>
            <ChevronDown class="size-3 text-ink-muted" :stroke-width="1.75" aria-hidden="true" />
          </UiButton>

          <div
            v-if="chartMenuOpen"
            role="menu"
            aria-label="Integrated chart presets"
            class="absolute right-0 z-40 mt-1 w-60 rounded-lg border border-border-strong bg-surface p-1 shadow-lg"
          >
            <button
              v-for="preset in CHART_PRESETS"
              :key="preset.id"
              type="button"
              role="menuitem"
              class="flex w-full flex-col rounded-md px-2.5 py-1.5 text-left hover:bg-surface-subtle cursor-pointer"
              @click="
                emit('openChart', preset.id);
                chartMenuOpen = false;
              "
            >
              <span class="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Sparkles class="size-3 text-accent" :stroke-width="1.75" aria-hidden="true" />
                {{ preset.label }}
              </span>
              <span class="text-[11px] text-ink-muted">{{ preset.description }}</span>
            </button>
          </div>
        </div>

        <UiButton variant="secondary" size="xs" @click="emit('exportExcel')">
          <Download class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          <span>Export Excel</span>
        </UiButton>

        <UiButton variant="secondary" size="xs" @click="emit('exportCsv')">
          <span>CSV</span>
        </UiButton>

        <UiButton
          variant="ghost"
          size="xs"
          title="Reset sorting, grouping, columns, and filters"
          aria-label="Reset ledger view"
          @click="emit('resetView')"
        >
          <RotateCcw class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        </UiButton>
      </div>
    </div>

    <!-- Collapsible In-Grid Find Bar (Ctrl+F) -->
    <div
      v-if="findOpen"
      class="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2 text-xs"
    >
      <span class="font-medium text-ink-muted">Find in grid:</span>
      <input
        ref="findInputRef"
        :value="findText"
        type="text"
        aria-label="Find matching text inside ledger cells"
        placeholder="Highlight text in cells…"
        class="h-7 w-56 rounded border border-border-strong bg-surface px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        @input="emit('update:findText', ($event.target as HTMLInputElement).value)"
        @keydown.enter.prevent="
          ($event as KeyboardEvent).shiftKey ? emit('findPrevious') : emit('findNext')
        "
      />
      <div class="flex items-center gap-1">
        <UiButton
          variant="secondary"
          size="xs"
          aria-label="Previous match"
          @click="emit('findPrevious')"
        >
          <ChevronLeft class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        </UiButton>
        <UiButton variant="secondary" size="xs" aria-label="Next match" @click="emit('findNext')">
          <ChevronRight class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        </UiButton>
      </div>
      <span v-if="findMatchLabel" class="font-mono text-[11px] text-ink-muted tabular-nums">
        {{ findMatchLabel }}
      </span>
      <button
        type="button"
        aria-label="Close in-grid find bar"
        class="ml-auto inline-flex size-6 items-center justify-center rounded text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
        @click="emit('toggleFind')"
      >
        <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ChevronDown,
  Database,
  Eye,
  EyeOff,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from '@lucide/vue';
import { onClickOutside } from '@vueuse/core';
import { computed, ref } from 'vue';
import UiBadge from '@/components/ui/UiBadge.vue';
import UiButton from '@/components/ui/UiButton.vue';
import UiToggle from '@/components/ui/UiToggle.vue';
import type { StatementOption } from '@/stores/statements';
import { formatDateRange } from '@/utils/date';
import { formatIbanShort } from '@/utils/iban';

const props = defineProps<{
  statements: readonly StatementOption[];
  activeStatementId: string | null;
  hasLoadedFiles: boolean;
  isParsing: boolean;
  privacyMode: boolean;
  persistLocally: boolean;
  storageAvailable: boolean;
  isDark: boolean;
}>();

const emit = defineEmits<{
  filesSelected: [files: File[]];
  selectStatement: [fileId: string, statementId: string];
  removeFile: [fileId: string];
  togglePrivacy: [];
  togglePersist: [];
  toggleTheme: [];
  clearSession: [];
}>();

const dropdownOpen = ref(false);
const dropdownRef = ref<HTMLElement | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

onClickOutside(dropdownRef, () => {
  dropdownOpen.value = false;
});

const activeOption = computed(() =>
  props.statements.find((opt) => opt.statement.id === props.activeStatementId),
);

function statementAccountLabel(opt: StatementOption): string {
  if (props.privacyMode) return 'Redacted Account';
  return opt.statement.account.name ?? opt.statement.account.ownerName ?? opt.statement.statementId;
}

function statementAccountIdShort(opt: StatementOption): string {
  const iban = opt.statement.account.iban;
  if (iban) {
    return props.privacyMode ? `${iban.slice(0, 4)}···••••` : formatIbanShort(iban);
  }
  if (opt.statement.account.otherId) {
    return props.privacyMode ? '••••' : opt.statement.account.otherId;
  }
  return '';
}

function triggerFilePicker(): void {
  fileInputRef.value?.click();
}

function handleFileInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    emit('filesSelected', Array.from(input.files));
    input.value = '';
  }
}

function chooseStatement(opt: StatementOption): void {
  emit('selectStatement', opt.fileId, opt.statement.id);
  dropdownOpen.value = false;
}
</script>

<template>
  <header
    class="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-1.5"
  >
    <!-- Brand + Active Statement Switcher -->
    <div class="flex min-w-0 items-center gap-3">
      <div class="flex shrink-0 items-center gap-2">
        <span
          class="flex size-6 items-center justify-center rounded-md bg-ink text-xs font-bold text-surface select-none"
          aria-hidden="true"
        >
          C
        </span>
        <span class="text-sm font-semibold tracking-tight text-ink">CAMT.053 Viewer</span>
      </div>

      <div v-if="activeOption" ref="dropdownRef" class="relative min-w-0">
        <button
          type="button"
          :aria-expanded="dropdownOpen"
          aria-haspopup="listbox"
          class="flex h-8 max-w-[440px] items-center gap-2 rounded-md border border-border-strong bg-surface-subtle/60 px-2.5 text-left text-xs transition-colors hover:bg-surface-subtle cursor-pointer"
          @click="dropdownOpen = !dropdownOpen"
        >
          <span class="sr-only">Switch statement: </span>
          <span class="truncate font-semibold text-ink">
            {{ statementAccountLabel(activeOption) }}
          </span>
          <span
            v-if="statementAccountIdShort(activeOption)"
            class="hidden shrink-0 font-mono text-ink-muted sm:inline"
          >
            {{ statementAccountIdShort(activeOption) }}
          </span>
          <span
            v-if="formatDateRange(activeOption.statement.fromDate, activeOption.statement.toDate)"
            class="hidden shrink-0 font-mono text-ink-muted tabular-nums md:inline"
          >
            · {{ formatDateRange(activeOption.statement.fromDate, activeOption.statement.toDate) }}
          </span>
          <span class="shrink-0 font-mono text-ink-muted">
            ({{ activeOption.statement.currency }})
          </span>
          <UiBadge v-if="activeOption.pagination" tone="accent" class="ml-0.5">
            P{{ activeOption.pagination.pageNumber
            }}{{ activeOption.pagination.lastPage ? '' : '+' }}
          </UiBadge>
          <ChevronDown
            class="size-3.5 shrink-0 text-ink-muted"
            :stroke-width="1.75"
            aria-hidden="true"
          />
        </button>

        <div
          v-if="dropdownOpen"
          role="listbox"
          aria-label="Loaded CAMT.053 statements"
          class="absolute top-full left-0 z-40 mt-1 w-[380px] max-w-[90vw] rounded-lg border border-border-strong bg-surface p-1 shadow-lg"
        >
          <div class="px-2.5 py-1.5 text-[11px] font-semibold text-ink-muted">
            Loaded Statements ({{ statements.length }})
          </div>
          <ul class="max-h-72 overflow-y-auto">
            <li
              v-for="opt in statements"
              :key="opt.statement.id"
              class="flex items-center gap-1 rounded-md"
            >
              <button
                type="button"
                role="option"
                :aria-selected="opt.statement.id === activeStatementId"
                :class="[
                  'flex min-w-0 flex-1 flex-col rounded-md px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                  opt.statement.id === activeStatementId
                    ? 'bg-surface-hover text-ink'
                    : 'hover:bg-surface-subtle text-ink-secondary',
                ]"
                @click="chooseStatement(opt)"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate font-semibold text-ink">
                    {{ statementAccountLabel(opt) }}
                  </span>
                  <span class="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
                    {{ opt.statement.entries.length }} entries · {{ opt.statement.currency }}
                  </span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-muted">
                  <span class="truncate font-mono">{{ opt.fileName }}</span>
                  <span v-if="statementAccountIdShort(opt)" class="font-mono">
                    {{ statementAccountIdShort(opt) }}
                  </span>
                  <span
                    v-if="formatDateRange(opt.statement.fromDate, opt.statement.toDate)"
                    class="font-mono tabular-nums"
                  >
                    {{ formatDateRange(opt.statement.fromDate, opt.statement.toDate) }}
                  </span>
                  <span
                    v-if="opt.statement.reconciliation.status === 'mismatch'"
                    class="font-medium text-warning"
                  >
                    Mismatch
                  </span>
                </div>
              </button>
              <button
                type="button"
                :aria-label="`Remove ${opt.fileName}`"
                title="Remove file"
                class="mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                @click.stop="emit('removeFile', opt.fileId)"
              >
                <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Right Controls -->
    <div class="flex flex-wrap items-center gap-1.5">
      <UiBadge tone="credit" class="h-7 px-2.5">
        <ShieldCheck class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        <span>Local-only · {{ persistLocally ? 'IndexedDB' : 'Memory' }}</span>
      </UiBadge>

      <UiToggle
        v-if="hasLoadedFiles"
        :pressed="privacyMode"
        label="Redact"
        :value-text="privacyMode ? 'On' : 'Off'"
        tone="warning"
        @toggle="emit('togglePrivacy')"
      >
        <template #icon>
          <EyeOff v-if="privacyMode" class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          <Eye v-else class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        </template>
      </UiToggle>

      <UiToggle
        :pressed="persistLocally"
        :disabled="!storageAvailable"
        label="Save Local"
        :value-text="persistLocally ? 'On' : 'Off'"
        tone="accent"
        title="Opt-in local browser persistence (IndexedDB). Off = memory-only."
        @toggle="emit('togglePersist')"
      >
        <template #icon>
          <Database class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        </template>
      </UiToggle>

      <UiButton
        variant="secondary"
        size="sm"
        :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
        @click="emit('toggleTheme')"
      >
        <Sun v-if="isDark" class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        <Moon v-else class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        <span>{{ isDark ? 'Light' : 'Dark' }}</span>
      </UiButton>

      <UiButton variant="primary" size="sm" :disabled="isParsing" @click="triggerFilePicker">
        <Plus class="size-3.5" :stroke-width="2" aria-hidden="true" />
        <span>Load XML</span>
      </UiButton>

      <UiButton
        v-if="hasLoadedFiles"
        variant="secondary"
        size="sm"
        aria-label="Clear session and wipe local storage"
        @click="emit('clearSession')"
      >
        <Trash2 class="size-3.5 text-ink-muted" :stroke-width="1.75" aria-hidden="true" />
        <span>Clear</span>
      </UiButton>

      <input
        ref="fileInputRef"
        type="file"
        accept=".xml,text/xml,application/xml"
        multiple
        class="sr-only"
        aria-label="Load additional CAMT.053 XML files"
        @change="handleFileInput"
      />
    </div>
  </header>
</template>

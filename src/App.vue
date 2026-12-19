<script setup lang="ts">
import { useDropZone, useMediaQuery } from '@vueuse/core';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import UiDrawer from '@/components/ui/UiDrawer.vue';
import { useThemeMode } from '@/composables/useThemeMode';
import EntryInspector from '@/features/details/EntryInspector.vue';
import PdfViewerModal from '@/features/details/PdfViewerModal.vue';
import LedgerGrid from '@/features/ledger/LedgerGrid.vue';
import ReconciliationRibbon from '@/features/statement/ReconciliationRibbon.vue';
import WorkspaceHeader from '@/features/statement/WorkspaceHeader.vue';
import EmptyUploadState from '@/features/upload/EmptyUploadState.vue';
import ParseStatusBanners from '@/features/upload/ParseStatusBanners.vue';
import { useStatementsStore } from '@/stores/statements';
import { useTagsStore } from '@/stores/tags';
import { downloadXmlFile } from '@/utils/download';

const store = useStatementsStore();
const tagsStore = useTagsStore();

const pdfModalEntryId = ref<string | null>(null);
const pdfFocusTrigger = ref(0);

const pdfModalEntry = computed(() => {
  if (!pdfModalEntryId.value || !store.activeStatement) return undefined;
  return store.activeStatement.entries.find((e) => e.id === pdfModalEntryId.value);
});

const pdfModalUrl = computed(() => {
  void tagsStore.pdfLinksVersion;
  if (!pdfModalEntry.value) return '';
  return tagsStore.getPdfLink(pdfModalEntry.value.fingerprint) ?? '';
});

function openPdfModal(entryId: string): void {
  const entry = store.activeStatement?.entries.find((e) => e.id === entryId);
  if (!entry || !tagsStore.hasPdfLink(entry.fingerprint)) return;
  pdfModalEntryId.value = entryId;
}

function handleEditPdfFromGrid(entryId: string): void {
  store.selectEntry(entryId);
  pdfFocusTrigger.value += 1;
}

function handleExportTaggedXml(): void {
  const exported = store.buildActiveTaggedXml();
  if (!exported) return;
  downloadXmlFile(exported.xml, exported.fileName);
}
const { isDark, toggleDark } = useThemeMode();
const isWideDesktop = useMediaQuery('(min-width: 1120px)');

const appRootRef = ref<HTMLElement | null>(null);
const { isOverDropZone } = useDropZone(appRootRef, {
  onDrop(files) {
    if (files && files.length > 0 && store.hasLoadedFiles) {
      void store.loadFiles(files);
    }
  },
});

const selectedEntryIndex = computed(() => {
  if (!store.activeStatement || !store.selectedEntryId) return -1;
  return store.activeStatement.entries.findIndex((e) => e.id === store.selectedEntryId);
});

const canStepPrev = computed(() => selectedEntryIndex.value > 0);
const canStepNext = computed(
  () =>
    selectedEntryIndex.value >= 0 &&
    store.activeStatement !== undefined &&
    selectedEntryIndex.value < store.activeStatement.entries.length - 1,
);

function stepEntry(delta: -1 | 1): void {
  const stmt = store.activeStatement;
  if (!stmt || selectedEntryIndex.value < 0) return;
  const next = stmt.entries[selectedEntryIndex.value + delta];
  if (next) {
    store.selectEntry(next.id);
  }
}

function handleGlobalEscape(event: KeyboardEvent): void {
  if (event.defaultPrevented) return;
  if (event.key === 'Escape' && document.querySelector('[role="dialog"]')) {
    return;
  }
  if (event.key === 'Escape' && store.selectedEntryId) {
    store.selectEntry(null);
  }
}

onMounted(() => {
  void store.restoreFromIndexedDb();
  window.addEventListener('keydown', handleGlobalEscape);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalEscape);
});
</script>

<template>
  <div ref="appRootRef" class="relative flex h-screen flex-col overflow-hidden bg-canvas text-ink">
    <!-- Subtle window drag-over indicator when files are already loaded -->
    <div
      v-if="isOverDropZone && store.hasLoadedFiles"
      class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-2 border-dashed border-accent bg-accent-soft/80 backdrop-blur-[1px]"
    >
      <div
        class="rounded-lg border border-accent bg-surface px-6 py-4 text-sm font-semibold text-accent shadow-lg"
      >
        Drop CAMT.053 XML file(s) to load locally
      </div>
    </div>

    <WorkspaceHeader
      :statements="store.allStatements"
      :active-statement-id="store.activeStatement?.id ?? null"
      :has-loaded-files="store.hasLoadedFiles"
      :is-parsing="store.isParsing"
      :persist-locally="store.persistLocally"
      :storage-available="store.storageAvailable"
      :is-dark="isDark"
      @files-selected="store.loadFiles"
      @select-statement="store.selectStatement"
      @remove-file="store.removeFile"
      @toggle-persist="store.setPersistLocally(!store.persistLocally)"
      @toggle-theme="toggleDark()"
      @export-xml="handleExportTaggedXml"
      @clear-session="store.clearSession"
    />

    <ParseStatusBanners
      :errors="store.parseErrors"
      :warnings="store.activeDocumentWarnings"
      :summary-mismatches="store.activeStatement?.reconciliation.summaryMismatches ?? []"
      @dismiss-errors="store.dismissErrors"
    />

    <main class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <EmptyUploadState
        v-if="!store.activeStatement"
        :is-parsing="store.isParsing"
        @files-selected="store.loadFiles"
        @load-sample="store.loadSampleFixture"
      />

      <template v-else>
        <ReconciliationRibbon
          :statement="store.activeStatement"
          :schema-version="store.activeFile?.document.schemaVersion ?? 'unknown'"
        />

        <div class="flex min-h-0 flex-1 overflow-hidden">
          <LedgerGrid
            :statement="store.activeStatement"
            :selected-entry-id="store.selectedEntryId"
            :available-years="store.availableYears"
            :active-year="store.activeYear"
            :is-dark="isDark"
            @select-entry="store.selectEntry"
            @select-year="store.selectYear"
            @export-xml="handleExportTaggedXml"
            @open-pdf="openPdfModal"
            @edit-pdf="handleEditPdfFromGrid"
          />

          <!-- Wide Desktop Docked Transaction Inspector -->
          <aside
            v-if="isWideDesktop"
            aria-label="Transaction Inspector"
            class="h-full w-[348px] shrink-0 overflow-hidden border-l border-border bg-surface"
          >
            <EntryInspector
              :entry="store.selectedEntry"
              :can-step-prev="canStepPrev"
              :can-step-next="canStepNext"
              :show-close-button="Boolean(store.selectedEntry)"
              :focus-pdf-trigger="pdfFocusTrigger"
              @close="store.selectEntry(null)"
              @step-prev="stepEntry(-1)"
              @step-next="stepEntry(1)"
              @open-pdf="openPdfModal"
            />
          </aside>

          <!-- Narrow Viewport Slide-over Drawer -->
          <UiDrawer
            v-else
            :open="Boolean(store.selectedEntry)"
            label="Transaction Inspector"
            @close="store.selectEntry(null)"
          >
            <EntryInspector
              :entry="store.selectedEntry"
              :can-step-prev="canStepPrev"
              :can-step-next="canStepNext"
              :show-close-button="true"
              :focus-pdf-trigger="pdfFocusTrigger"
              @close="store.selectEntry(null)"
              @step-prev="stepEntry(-1)"
              @step-next="stepEntry(1)"
              @open-pdf="openPdfModal"
            />
          </UiDrawer>
        </div>
      </template>
    </main>

    <PdfViewerModal
      :open="Boolean(pdfModalEntry && pdfModalUrl)"
      :entry="pdfModalEntry"
      :pdf-url="pdfModalUrl"
      @close="pdfModalEntryId = null"
    />
  </div>
</template>

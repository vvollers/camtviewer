import { globalIgnores } from 'eslint/config';
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript';
import pluginVue from 'eslint-plugin-vue';
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting';

export default defineConfigWithVueTs(
  {
    name: 'app/files-to-lint',
    files: ['**/*.{ts,mts,tsx,vue}'],
  },
  globalIgnores([
    '**/dist/**',
    '**/dist-ssr/**',
    '**/coverage/**',
    '**/playwright-report/**',
    '**/test-results/**',
  ]),
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommended,
  {
    name: 'architecture/domain-boundary',
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'vue',
                'vue/*',
                'pinia',
                'ag-grid-community',
                'ag-grid-enterprise',
                'ag-grid-vue3',
                'ag-charts-enterprise',
                '@/lib/*',
                '@/stores/*',
                '@/features/*',
                '@/components/*',
                '@/composables/*',
              ],
              message:
                'src/domain/ must remain pure TypeScript with zero Vue, Pinia, AG Grid, or UI imports.',
            },
          ],
        },
      ],
    },
  },
  {
    name: 'architecture/ui-primitives-boundary',
    files: ['src/components/ui/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/domain/*', '@/stores/*', '@/features/*'],
              message: 'src/components/ui/ must remain domain-agnostic.',
            },
          ],
        },
      ],
    },
  },
  skipFormatting,
);

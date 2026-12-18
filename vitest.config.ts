import { mergeConfig, defineConfig, configDefaults } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default defineConfig((env) =>
  mergeConfig(
    viteConfig(env),
    defineConfig({
      test: {
        environment: 'jsdom',
        include: ['src/**/*.spec.ts', 'tests/unit/**/*.spec.ts'],
        exclude: [...configDefaults.exclude, 'tests/e2e/**'],
        coverage: {
          provider: 'v8',
          reporter: ['text', 'html'],
          include: ['src/**/*.{ts,vue}'],
          exclude: ['src/main.ts', 'src/env.d.ts', 'src/**/*.spec.ts'],
        },
      },
    }),
  ),
);

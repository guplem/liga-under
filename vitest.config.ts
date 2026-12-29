import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['shared/**/*.test.ts', 'script/**/*.test.ts', 'site/**/*.test.ts', 'tools/**/*.test.ts'], testTimeout: 20000 } });

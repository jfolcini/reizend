import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config.ts';

/** For Stryker: all test files that meet a mutant share one process. Starting one for each of them took longer than the tests. */
export default mergeConfig(base, defineConfig({ test: { isolate: false } }));

import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'.',testMatch:'*.spec.ts',reporter:[['list'],['../dist/reporter.js']],use:{trace:'retain-on-failure'}});

/** What the fuzzer has collected, tried once more: every text that has reached new code or broken something so far. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TARGETS } from './fuzz/targets.ts';

const corpus = path.join(import.meta.dirname, 'fuzz', 'corpus');

describe('texts from outside', () => {
  it('have a corpus for every target', () => {
    expect(readdirSync(corpus).sort()).toEqual(Object.keys(TARGETS).sort());
  });

  for (const [name, target] of Object.entries(TARGETS))
    it(`${name}: nothing in the corpus breaks a promise`, () => {
      const files = readdirSync(path.join(corpus, name));
      expect(files).not.toHaveLength(0);
      for (const file of files) {
        const text = readFileSync(path.join(corpus, name, file), 'utf8');
        expect(() => target(text), file).not.toThrow();
      }
    });
});

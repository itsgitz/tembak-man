import { test, expect, describe } from 'bun:test';
import { prewarmTasks, prewarmSprites } from './prewarm.js';

describe('prewarm', () => {
  test('exports one task per idle slot, each a function', () => {
    expect(prewarmTasks.length).toBeGreaterThan(0);
    for (const t of prewarmTasks) expect(typeof t).toBe('function');
  });

  test('running all tasks twice does not throw', () => {
    prewarmSprites();
    expect(() => prewarmSprites()).not.toThrow();
  });
});

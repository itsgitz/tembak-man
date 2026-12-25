import { describe, test, expect } from 'bun:test';
import { buildPrewarmTasks, prewarmStartCount } from './prewarm.js';
import { HERO_IDS, type HeroId } from '../heroes.js';

describe('prewarm', () => {
  test.each([...HERO_IDS])('all tasks for %s run, and run again, without errors', (hero: HeroId) => {
    const tasks = buildPrewarmTasks(hero);
    expect(tasks.length).toBeGreaterThan(prewarmStartCount);
    for (const pass of [1, 2]) for (const task of tasks) expect(task, `pass ${pass}`).not.toThrow();
  });
});

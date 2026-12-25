import { test, expect, describe } from 'bun:test';
import { HERO_IDS, DEFAULT_HERO, HERO_NAMES, parseHeroId } from './heroes.js';

describe('heroes', () => {
  test('default hero is one of the ids', () => {
    expect(HERO_IDS).toContain(DEFAULT_HERO);
    expect(DEFAULT_HERO).toBe('caping');
  });

  test('every hero has an upper-case name', () => {
    for (const id of HERO_IDS) expect(HERO_NAMES[id]).toBe(HERO_NAMES[id].toUpperCase());
  });

  test('parseHeroId keeps known ids', () => {
    for (const id of HERO_IDS) expect(parseHeroId(id)).toBe(id);
  });

  test('parseHeroId maps anything unknown to the default', () => {
    for (const v of [undefined, null, '', 'CAPING', 'nobody', 3, {}, ['kurir'], 'constructor', '__proto__']) {
      expect(parseHeroId(v)).toBe(DEFAULT_HERO);
    }
  });
});

import { HERO_STORAGE_KEY, readStoredHero, writeStoredHero } from './heroes.js';

function fakeStorage(init: Record<string, string> = {}, opts: { throws?: boolean } = {}) {
  const data = { ...init };
  return {
    data,
    getItem(k: string) { if (opts.throws) throw new Error('denied'); return k in data ? data[k] : null; },
    setItem(k: string, v: string) { if (opts.throws) throw new Error('full'); data[k] = v; },
  };
}

describe('hero storage', () => {
  test('uses the tembakMan:hero key', () => {
    expect(HERO_STORAGE_KEY).toBe('tembakMan:hero');
  });

  test('reads the stored hero, default when absent or unknown', () => {
    expect(readStoredHero(fakeStorage({ 'tembakMan:hero': 'kurir' }))).toBe('kurir');
    expect(readStoredHero(fakeStorage())).toBe(DEFAULT_HERO);
    expect(readStoredHero(fakeStorage({ 'tembakMan:hero': 'nobody' }))).toBe(DEFAULT_HERO);
  });

  test('a storage that throws reads as the default and does not throw', () => {
    expect(readStoredHero(fakeStorage({}, { throws: true }))).toBe(DEFAULT_HERO);
    expect(readStoredHero(undefined)).toBe(DEFAULT_HERO);
  });

  test('writes the hero and ignores a storage that throws', () => {
    const s = fakeStorage();
    writeStoredHero(s, 'pendekar');
    expect(s.data['tembakMan:hero']).toBe('pendekar');
    expect(() => writeStoredHero(fakeStorage({}, { throws: true }), 'kurir')).not.toThrow();
    expect(() => writeStoredHero(undefined, 'kurir')).not.toThrow();
  });
});

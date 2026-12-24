import { beforeEach, describe, expect, it } from 'vitest';
import { createMinimalGameState } from '../../utils/testHelpers.ts';
import {
  BACKUP_INTERVAL_MS,
  BACKUP_KEYS,
  ERASED_BACKUP_KEY,
  eraseSave,
  pickLoadableKey,
  SAVE_KEY,
  writeSave,
} from '../saveService.ts';

describe('saveService', () => {
  beforeEach(() => localStorage.clear());

  it('never writes a broken state over a good save', () => {
    writeSave(createMinimalGameState());
    const good = localStorage.getItem(SAVE_KEY);
    expect(writeSave({} as never)).toBe(false);
    expect(localStorage.getItem(SAVE_KEY)).toBe(good);
  });

  it('rotates the previous save into a backup at most every few minutes', () => {
    const at = (level: number) => {
      const s = createMinimalGameState();
      s.resources.level = level;
      return s;
    };
    writeSave(at(1), undefined, 1000);
    writeSave(at(2), undefined, 2000 + BACKUP_INTERVAL_MS);
    writeSave(at(3), undefined, 3000 + BACKUP_INTERVAL_MS);
    const level = (key: string) => JSON.parse(localStorage.getItem(key) as string).resources.level;
    expect(level(SAVE_KEY)).toBe(3);
    expect(level(BACKUP_KEYS[0])).toBe(1);
    expect(BACKUP_KEYS.every((k) => !k.startsWith(SAVE_KEY))).toBe(true);
  });

  it('falls back to the newest backup when the save does not parse', () => {
    localStorage.setItem(SAVE_KEY, '{nope');
    localStorage.setItem(BACKUP_KEYS[1], JSON.stringify(createMinimalGameState()));
    expect(pickLoadableKey()).toBe(BACKUP_KEYS[1]);
  });

  it('erasing leaves nothing for startup to load, but keeps one copy aside', () => {
    writeSave(createMinimalGameState(), undefined, 1000);
    writeSave(createMinimalGameState(), undefined, 2000 + BACKUP_INTERVAL_MS);
    expect(localStorage.getItem(BACKUP_KEYS[0])).not.toBeNull();
    eraseSave();
    expect(pickLoadableKey()).toBeNull();
    expect(localStorage.getItem(ERASED_BACKUP_KEY)).not.toBeNull();
  });
});

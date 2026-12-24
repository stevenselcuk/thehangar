import { describe, expect, it } from 'vitest';
import { minigameDifficulty } from '../../src/data/minigames.ts';
import { applyMinigameOutcome } from '../../src/logic/minigameOutcome.ts';
import { createMinimalGameState } from '../../src/utils/testHelpers.ts';

const run = (result: 'perfect' | 'good' | 'fail') => {
  const s = createMinimalGameState();
  s.resources.experience = 100;
  s.resources.credits = 50;
  s.resources.rivets = 20;
  s.resources.suspicion = 10;
  s.resources.sanity = 80;
  const before = { ...s.resources };
  // what the action itself did
  s.resources.experience += 40;
  s.resources.credits += 10;
  s.resources.rivets -= 5; // consumed
  s.resources.suspicion += 4;
  const logs: string[] = [];
  applyMinigameOutcome(s, before, 'INSTALL_RIVETS', result, (t) => logs.push(t));
  return { r: s.resources, logs };
};

describe('applyMinigameOutcome', () => {
  it('perfect raises gains, softens suspicion, logs', () => {
    const { r, logs } = run('perfect');
    expect(r.experience).toBe(160);
    expect(r.credits).toBe(65);
    expect(r.rivets).toBe(15);
    expect(r.suspicion).toBe(12);
    expect(logs).toHaveLength(1);
  });

  it('good leaves the action as it was', () => {
    const { r, logs } = run('good');
    expect(r.experience).toBe(140);
    expect(r.suspicion).toBe(14);
    expect(logs).toHaveLength(0);
  });

  it('fail cuts gains, raises suspicion and costs sanity', () => {
    const { r } = run('fail');
    expect(r.experience).toBe(114);
    expect(r.rivets).toBe(15);
    expect(r.suspicion).toBe(16);
    expect(r.sanity).toBe(77);
  });

  it('difficulty climbs with level, fatigue and lost sanity', () => {
    const fresh = minigameDifficulty(1, 0, 100);
    const worn = minigameDifficulty(30, 80, 30);
    expect(fresh).toBeLessThan(0.3);
    expect(worn).toBeGreaterThan(0.8);
    expect(worn).toBeLessThanOrEqual(1);
  });
});

import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/state/gameReducer.ts';
import { createMinimalGameState } from '@/utils/testHelpers.ts';
import { generateNightShiftLogs } from '@/data/nightShiftLogs.ts';

describe('night shift report', () => {
  it('writes the logs generated while the player was away into the log', () => {
    const state = createMinimalGameState();
    state.logs = [];
    const report = generateNightShiftLogs(3, 50);
    expect(report).toHaveLength(3);

    const next = gameReducer(state, { type: 'APPEND_LOGS', payload: report });

    expect(next.logs.map((l) => l.text).sort()).toEqual(report.map((l) => l.text).sort());
  });
});

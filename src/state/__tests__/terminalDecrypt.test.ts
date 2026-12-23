import { describe, expect, it } from 'vitest';
import { KARDEX_INTEL_LOGS } from '../../data/flavor.ts';
import { createMinimalGameState } from '../../utils/testHelpers.ts';
import { composeAction } from '../reducerComposer.ts';
import { kardexIntelFlag } from '../slices/terminalSlice.ts';

describe('decrypt through the game', () => {
  it('keeps the read mark, so the next decrypt reads the next record', () => {
    let s = createMinimalGameState();
    s.resources.level = 40;
    s.resources.kardexFragments = 2;
    const decrypt = {
      type: 'ARCHIVE_ACTION',
      payload: { command: 'decrypt', triggerEvent: () => {} },
    };
    s = composeAction(s, decrypt);
    expect(s.flags.storyFlags[kardexIntelFlag(0)]).toBe(true);
    s = composeAction(s, decrypt);
    expect(s.archiveTerminal.output).toContain(KARDEX_INTEL_LOGS[1]);
    expect(s.resources.kardexFragments).toBe(0);
  });
});

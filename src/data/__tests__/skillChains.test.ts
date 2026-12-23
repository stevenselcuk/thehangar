import { describe, expect, it } from 'vitest';
import { skillChains, skillsData } from '../skills.ts';

describe('skillChains', () => {
  it('puts every skill directly below the one it needs', () => {
    for (const tree of [skillsData.mechanic, skillsData.watcher]) {
      const chains = skillChains(tree);
      expect(chains.flat()).toHaveLength(tree.length);
      for (const chain of chains) {
        chain.slice(1).forEach((skill, i) => expect(skill.prereq).toBe(chain[i].id));
      }
    }
  });

  it('Tool Care leads to High-Torque Methods, not Night Shift Supervisor', () => {
    const chain = skillChains(skillsData.mechanic).find((c) => c[0].id === 'toolCare');
    expect(chain?.[1].id).toBe('highTorqueMethods');
  });
});

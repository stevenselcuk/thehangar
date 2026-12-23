import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';

/**
 * The dev affordances sit behind one switch, DEV_TOOLS_ENABLED. For now it
 * is on in production too, for playtesting a deployed build; setting it
 * back to `import.meta.env.DEV` hides them again. Asserted against the
 * source because import.meta.env.DEV is fixed to true under vitest.
 */
describe('DevMode gating', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../src/context/DevModeContext.tsx'),
    'utf8'
  );

  it('guards the global handle and the shortcut with the one switch', () => {
    expect(source).toMatch(/export const DEV_TOOLS_ENABLED: boolean = /);
    const guardCount = (source.match(/if \(!DEV_TOOLS_ENABLED\) return;/g) || []).length;
    expect(guardCount).toBeGreaterThanOrEqual(2);
  });

  it('does not attach window.enableDevMode before the switch is checked', () => {
    const attachIndex = source.indexOf('window.enableDevMode =');
    const guardIndex = source.indexOf('if (!DEV_TOOLS_ENABLED) return;');
    expect(attachIndex).toBeGreaterThan(guardIndex);
  });
});

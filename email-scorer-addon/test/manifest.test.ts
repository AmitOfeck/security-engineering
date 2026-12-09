import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync('appsscript.json', 'utf8'));

describe('manifest (AC-41)', () => {
  it('requests exactly the two narrow Gmail scopes plus script.storage (D-16, spec 3 AC-20)', () => {
    expect([...manifest.oauthScopes].sort()).toEqual([
      'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
      'https://www.googleapis.com/auth/gmail.addons.execute',
      'https://www.googleapis.com/auth/script.storage',
    ]);
  });

  it('has no outbound URL allowlist in spec 1', () => {
    expect(manifest.urlFetchWhitelist).toBeUndefined();
  });

  it('wires the contextual and homepage triggers to the global stubs', () => {
    expect(manifest.addOns.gmail.contextualTriggers[0].onTriggerFunction).toBe('onGmailMessage');
    expect(manifest.addOns.common.homepageTrigger.runFunction).toBe('onHomepage');
  });

  it('opens Settings from the add-on menu, and every callback has a global stub (D-41)', async () => {
    expect(manifest.addOns.common.universalActions).toEqual([{ label: 'Settings', runFunction: 'onSettings' }]);
    const { CALLBACKS } = await import('../src/card/settings');
    const build = readFileSync('build.mjs', 'utf8');
    for (const name of ['onSettings', ...Object.values(CALLBACKS)]) expect(build).toContain(`'${name}'`);
  });
});

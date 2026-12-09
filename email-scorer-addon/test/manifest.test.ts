import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync('appsscript.json', 'utf8'));

describe('manifest (AC-41)', () => {
  it('requests exactly the two narrow Gmail scopes', () => {
    expect([...manifest.oauthScopes].sort()).toEqual([
      'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
      'https://www.googleapis.com/auth/gmail.addons.execute',
    ]);
  });

  it('has no outbound URL allowlist in spec 1', () => {
    expect(manifest.urlFetchWhitelist).toBeUndefined();
  });

  it('wires the contextual and homepage triggers to the global stubs', () => {
    expect(manifest.addOns.gmail.contextualTriggers[0].onTriggerFunction).toBe('onGmailMessage');
    expect(manifest.addOns.common.homepageTrigger.runFunction).toBe('onHomepage');
  });
});

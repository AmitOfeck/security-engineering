import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RDAP_SERVERS } from '../src/core/lookup/rdapServers';
import { URLHAUS_HOST_ENDPOINT } from '../src/core/lookup/requests';
import { ANTHROPIC_MESSAGES_URL } from '../src/core/ai/request';

/** The allowlist prefix for the AI call (spec 4). Prefixes end in a slash, so it covers the /v1/ path. */
const ANTHROPIC_PREFIX = 'https://api.anthropic.com/v1/';

const manifest = JSON.parse(readFileSync('appsscript.json', 'utf8'));

describe('manifest (AC-41, spec 2 AC-15, spec 3 AC-20, spec 4 AC-12)', () => {
  it('requests exactly the D-16 scopes: two narrow Gmail scopes, external requests and storage', () => {
    expect([...manifest.oauthScopes].sort()).toEqual([
      'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
      'https://www.googleapis.com/auth/gmail.addons.execute',
      'https://www.googleapis.com/auth/script.external_request',
      'https://www.googleapis.com/auth/script.storage',
    ]);
  });

  it('allows outbound calls only to the RDAP servers in the map, URLhaus and the Anthropic Messages API (D-42, D-55)', () => {
    const expected = new Set([...Object.values(RDAP_SERVERS), URLHAUS_HOST_ENDPOINT, ANTHROPIC_PREFIX]);
    expect(ANTHROPIC_MESSAGES_URL.startsWith(ANTHROPIC_PREFIX)).toBe(true);
    expect(new Set(manifest.urlFetchWhitelist)).toEqual(expected);
    expect(manifest.urlFetchWhitelist).toHaveLength(expected.size);
    for (const prefix of manifest.urlFetchWhitelist) {
      expect(prefix).toMatch(/^https:\/\/[a-z0-9.-]+\/(\S+\/)?$/);
      expect(prefix).not.toContain('*');
    }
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

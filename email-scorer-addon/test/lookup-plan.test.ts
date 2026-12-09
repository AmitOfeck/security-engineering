// Spec 2: which domains are looked up, and what each request carries (D-42, D-43, D-44, D-47).
import { describe, expect, it } from 'vitest';
import { MAX_LOOKUPS, planLookups } from '../src/core/lookup/plan';
import { RDAP_SERVERS, rdapBase } from '../src/core/lookup/rdapServers';
import { rdapRequest, urlhausRequest, URLHAUS_HOST_ENDPOINT } from '../src/core/lookup/requests';
import { input } from './input';

const a = (href: string, text = 'here'): string => `<a href="${href}">${text}</a>`;
const domains = (html: string, from = 'Shop <news@example.com>', headerBlock = ''): string[] =>
  planLookups(input({ html, from, headerBlock })).domains.map((d) => d.domain);

describe('lookup plan (AC-13)', () => {
  it('puts the sender first, then link domains in order, each once', () => {
    const html = a('https://www.example.net/a') + a('https://shop.example.org/b') + a('https://example.net/c');
    expect(domains(html)).toEqual(['example.com', 'example.net', 'example.org']);
  });

  it('caps the lookups at 8 and counts the rest', () => {
    const html = Array.from({ length: 12 }, (_, i) => a(`https://site${i}.test/x`)).join('');
    const plan = planLookups(input({ html, from: 'a@example.com' }));
    expect(plan.domains).toHaveLength(MAX_LOOKUPS);
    expect(plan.domains[0]?.domain).toBe('example.com');
    expect(plan.skipped).toBe(5);
  });

  it('skips the own domain, free mail, brand domains, trackers, shared platforms and IPs', () => {
    const html = [
      'https://intranet.corp-example.com/x', // own domain from Delivered-To
      'https://www.paypal.com/signin', // brand official
      'https://u123.ct.sendgrid.net/ls/click?x', // tracker
      'https://github.com/user/repo', // shared platform
      'https://drive.google.com/file/d/1', // shared platform
      'http://203.0.113.5/login', // IP
      'mailto:someone@example.org', // not http(s)
      'https://www.google.com/url?q=https://unwrapped.example.net/p', // Gmail's wrapper, unwrapped (D-32)
    ].map((h) => a(h)).join('');
    expect(domains(html, 'Me <me@gmail.com>', 'Delivered-To: me@corp-example.com')).toEqual(['example.net']);
  });

  it('asks RDAP only for TLDs in the map, and never for private suffixes', () => {
    const plan = planLookups(input({ from: 'a@example.com', html: a('https://evil.github.io/x') + a('https://shop.test/') }));
    expect(plan.domains).toEqual([
      { domain: 'example.com', privateSuffix: false, rdapBase: 'https://rdap.verisign.com/com/v1/' },
      { domain: 'evil.github.io', privateSuffix: true, rdapBase: null },
      { domain: 'shop.test', privateSuffix: false, rdapBase: null },
    ]);
  });

  it('maps 34 TLDs to HTTPS base URLs ending in a slash, and none for unknown TLDs', () => {
    expect(Object.keys(RDAP_SERVERS)).toHaveLength(34);
    for (const url of Object.values(RDAP_SERVERS)) expect(url).toMatch(/^https:\/\/[a-z0-9.-]+\/([a-z0-9]+\/)*$/);
    expect(rdapBase('example.co.uk')).toBe('https://rdap.nominet.uk/uk/');
    expect(rdapBase('example.io')).toBeNull();
    expect(rdapBase('example.constructor')).toBeNull();
  });
});

describe('built requests (AC-11, AC-12)', () => {
  it('sends only the registrable domain, never a path, query, user part or address', () => {
    const html = [
      a('https://user:pw@login.example.net/reset?token=SECRET123&email=victim%40example.org#frag'),
      a('https://cdn.example.com.test.example.org/path/to/page.php?id=42'),
    ].join('');
    const plan = planLookups(input({ from: '"Bank" <alerts@mail.example.com>', subject: 'SECRET-SUBJECT', html }));
    const requests = plan.domains.flatMap((d) => [rdapRequest(d), urlhausRequest(d.domain, 'KEY')]).filter((r) => r !== null);
    const sent = requests.map((r) => `${r.url} ${r.payload ?? ''}`);
    expect(sent).toEqual([
      'https://rdap.verisign.com/com/v1/domain/example.com ',
      `${URLHAUS_HOST_ENDPOINT} host=example.com`,
      'https://rdap.verisign.com/net/v1/domain/example.net ',
      `${URLHAUS_HOST_ENDPOINT} host=example.net`,
      'https://rdap.publicinterestregistry.org/rdap/domain/example.org ',
      `${URLHAUS_HOST_ENDPOINT} host=example.org`,
    ]);
    const all = JSON.stringify(requests);
    for (const secret of ['SECRET', 'victim', 'reset', 'login', 'alerts', 'pw@', 'path', 'id=42']) expect(all).not.toContain(secret);
  });

  it('sets the timeout, no redirects and muted HTTP errors on every request; the key only in the header', () => {
    const rdap = rdapRequest({ domain: 'example.com', privateSuffix: false, rdapBase: 'https://rdap.verisign.com/com/v1/' });
    const urlhaus = urlhausRequest('example.com', 'KEY');
    for (const r of [rdap, urlhaus]) {
      expect(r).toMatchObject({ timeoutSeconds: 5, followRedirects: false, muteHttpExceptions: true, validateHttpsCertificates: true });
    }
    expect(urlhaus.headers).toEqual({ 'Auth-Key': 'KEY' });
    expect(`${urlhaus.url}${urlhaus.payload}`).not.toContain('KEY');
    expect(rdap?.headers).toEqual({ Accept: 'application/rdap+json' });
  });
});

// Domain helpers built on tldts (Public Suffix List, private section included) and punycode (D-18).
// Apps Script has no URL class and no IDNA helper, so both come from these libraries.
import { toASCII, toUnicode } from 'punycode/punycode.js';
import { parse } from 'tldts';

const OPTIONS = { allowPrivateDomains: true } as const;

export type HostInfo = {
  /** Lowercase ASCII host (punycode form for international names). */
  host: string;
  /** Registrable domain in ASCII, e.g. paypal.co.uk or evil.github.io; null for IPs and bare suffixes. */
  domain: string | null;
  /** The label in front of the public suffix, decoded to Unicode (`paypal`, `p\u0430ypal`). */
  label: string;
  isIp: boolean;
  /** Any punycode (`xn--`) label or non-ASCII character in the host. */
  isPunycode: boolean;
  /** True when the suffix is on the Public Suffix List (so it is a real domain name, not "file.txt"). */
  knownSuffix: boolean;
};

function safeToAscii(host: string): string {
  try {
    return toASCII(host);
  } catch {
    return host;
  }
}

function safeToUnicode(label: string): string {
  try {
    return toUnicode(label);
  } catch {
    return label;
  }
}

/** Accepts a URL, a host or a bare domain. tldts takes the host after any `user@` part. */
export function hostInfo(input: string): HostInfo | null {
  const first = parse(input.trim(), OPTIONS);
  if (!first.hostname) return null;
  const rawHost = first.hostname.toLowerCase().replace(/\.$/, '');
  const host = safeToAscii(rawHost);
  if (first.isIp) {
    return { host, domain: null, label: '', isIp: true, isPunycode: false, knownSuffix: false };
  }
  const ascii = parse(host, OPTIONS);
  const isPunycode = /(^|\.)xn--/.test(host) || /[^ -~]/.test(rawHost);
  return {
    host,
    domain: ascii.domain,
    label: safeToUnicode(ascii.domainWithoutSuffix ?? ''),
    isIp: false,
    isPunycode,
    knownSuffix: Boolean(ascii.isIcann || ascii.isPrivate),
  };
}

export function registrableDomain(input: string): string | null {
  return hostInfo(input)?.domain ?? null;
}

/** True when the registrable domain sits on a private suffix such as `github.io` (D-43). */
export function onPrivateSuffix(domain: string): boolean {
  return Boolean(parse(domain, OPTIONS).isPrivate);
}

// RDAP servers by TLD (D-42). Copied from IANA's RDAP bootstrap file for domains,
// https://data.iana.org/rdap/dns.json, publication 2026-12-02T20:00:03Z. Each server was called once on
// 2026-12-09 and returned a registration date. A TLD that is not here gets no request and shows
// "Domain age unavailable". Every base URL must also be in appsscript.json's urlFetchWhitelist
// (test/manifest.test.ts checks both ways). To add a TLD: copy its first URL from the IANA file,
// add it here and to the manifest.
export const RDAP_BOOTSTRAP_PUBLICATION = '2026-12-02T20:00:03Z';

export const RDAP_SERVERS: Readonly<Record<string, string>> = {
  com: 'https://rdap.verisign.com/com/v1/',
  net: 'https://rdap.verisign.com/net/v1/',
  org: 'https://rdap.publicinterestregistry.org/rdap/',
  info: 'https://rdap.identitydigital.services/rdap/',
  biz: 'https://rdap.nic.biz/',
  xyz: 'https://rdap.centralnic.com/xyz/',
  top: 'https://rdap.zdnsgtld.com/top/',
  online: 'https://rdap.radix.host/rdap/',
  site: 'https://rdap.radix.host/rdap/',
  store: 'https://rdap.radix.host/rdap/',
  shop: 'https://rdap.gmoregistry.net/rdap/',
  icu: 'https://rdap.centralnic.com/icu/',
  live: 'https://rdap.identitydigital.services/rdap/',
  click: 'https://rdap.registry.click/rdap/',
  link: 'https://rdap.uniregistry.net/rdap/',
  club: 'https://rdap.nic.club/',
  vip: 'https://rdap.nic.vip/',
  tech: 'https://rdap.radix.host/rdap/',
  website: 'https://rdap.radix.host/rdap/',
  space: 'https://rdap.radix.host/rdap/',
  fun: 'https://rdap.radix.host/rdap/',
  pw: 'https://rdap.radix.host/rdap/',
  cc: 'https://tld-rdap.verisign.com/cc/v1/',
  tv: 'https://rdap.nic.tv/',
  ai: 'https://rdap.identitydigital.services/rdap/',
  app: 'https://pubapi.registry.google/rdap/',
  dev: 'https://pubapi.registry.google/rdap/',
  page: 'https://pubapi.registry.google/rdap/',
  uk: 'https://rdap.nominet.uk/uk/',
  fr: 'https://rdap.nic.fr/',
  nl: 'https://rdap.sidn.nl/',
  ca: 'https://rdap.ca.fury.ca/rdap/',
  br: 'https://rdap.registro.br/',
  'in': 'https://rdap.nixiregistry.in/rdap/',
};

/** The RDAP base URL for a registrable domain's TLD, or null when the TLD is not in the map. */
export function rdapBase(domain: string): string | null {
  const tld = domain.slice(domain.lastIndexOf('.') + 1);
  return Object.prototype.hasOwnProperty.call(RDAP_SERVERS, tld) ? (RDAP_SERVERS[tld] as string) : null;
}

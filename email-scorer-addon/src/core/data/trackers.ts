// Click-tracking and link-wrapping hosts whose links legitimately show one domain and go to
// another (D-23). A link whose host is, or is under, one of these is not a "text mismatch".
//
// Seeded from Rspamd (Apache-2.0, https://github.com/rspamd/rspamd):
//   conf/maps.d/redirectors.inc - only the email-service entries are kept. URL shorteners such
//     as bit.ly and t.co are deliberately NOT here: "text shows paypal.com, link goes to bit.ly"
//     is a classic trick.
//   conf/maps.d/phishing_trusted_redirectors.inc - security gateways that rewrite links.
export const TRACKER_HOSTS: readonly string[] = [
  // Email services (redirectors.inc)
  'sendgrid.net', 'list-manage.com', 'mandrillapp.com', 'rs6.net', 'klclick.com', 'klclick1.com',
  'awstrack.me', 'mlsend.com', 'sendibm1.com', 'mjt.lu', 'convertkit-mail.com',
  // Security link wrappers (phishing_trusted_redirectors.inc)
  'urldefense.proofpoint.com', 'urldefense.com', 'safelinks.protection.outlook.com',
  'url.us.m.mimecastprotect.com', 'url.uk.m.mimecastprotect.com', 'linkprotect.cudasvc.com', 'secure-web.cisco.com',
];

export function isTrackerHost(host: string): boolean {
  return TRACKER_HOSTS.some((t) => host === t || host.endsWith(`.${t}`));
}

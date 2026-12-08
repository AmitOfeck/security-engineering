// Brands checked for impersonation (D-21). Chosen from the brands that public brand-phishing
// reports rank as most impersonated. `keywords` are matched as whole words in the display name;
// `lookalikeLabels` are the distinctive labels that lookalike domains imitate (D-22); `official`
// lists registrable domains the brand really sends from, also used for D-5's DMARC condition.

export type Brand = { name: string; keywords: string[]; lookalikeLabels: string[]; official: string[] };

export const BRANDS: Brand[] = [
  {
    name: 'Microsoft',
    keywords: ['microsoft', 'office 365', 'office365', 'outlook', 'onedrive', 'sharepoint'],
    lookalikeLabels: ['microsoft', 'outlook', 'office365', 'onedrive', 'sharepoint', 'hotmail'],
    official: ['microsoft.com', 'office.com', 'office365.com', 'outlook.com', 'live.com', 'hotmail.com',
      'microsoftonline.com', 'sharepoint.com', 'onedrive.com', 'microsoft365.com', 'msn.com'],
  },
  {
    name: 'Google',
    keywords: ['google', 'gmail', 'youtube'],
    lookalikeLabels: ['google', 'gmail', 'youtube'],
    official: ['google.com', 'gmail.com', 'googlemail.com', 'youtube.com'],
  },
  {
    name: 'Apple',
    keywords: ['apple', 'icloud', 'itunes'],
    lookalikeLabels: ['apple', 'icloud', 'itunes'],
    official: ['apple.com', 'icloud.com', 'me.com', 'mac.com', 'itunes.com'],
  },
  {
    name: 'Amazon',
    keywords: ['amazon'],
    lookalikeLabels: ['amazon'],
    official: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es',
      'amazon.ca', 'amazon.co.jp', 'amazon.in', 'amazon.com.au'],
  },
  {
    name: 'PayPal',
    keywords: ['paypal'],
    lookalikeLabels: ['paypal'],
    official: ['paypal.com', 'paypal.co.uk', 'paypal.de', 'paypal.fr', 'paypal.it', 'paypal.es'],
  },
  {
    name: 'Meta',
    keywords: ['facebook', 'instagram', 'whatsapp', 'meta'],
    lookalikeLabels: ['facebook', 'instagram', 'whatsapp'],
    official: ['facebook.com', 'facebookmail.com', 'meta.com', 'instagram.com', 'whatsapp.com'],
  },
  { name: 'LinkedIn', keywords: ['linkedin'], lookalikeLabels: ['linkedin'], official: ['linkedin.com'] },
  { name: 'Netflix', keywords: ['netflix'], lookalikeLabels: ['netflix'], official: ['netflix.com'] },
  { name: 'DHL', keywords: ['dhl'], lookalikeLabels: ['dhl'], official: ['dhl.com', 'dhl.de'] },
  { name: 'DocuSign', keywords: ['docusign'], lookalikeLabels: ['docusign'], official: ['docusign.com', 'docusign.net'] },
  { name: 'Dropbox', keywords: ['dropbox'], lookalikeLabels: ['dropbox'], official: ['dropbox.com', 'dropboxmail.com'] },
  { name: 'Adobe', keywords: ['adobe', 'acrobat'], lookalikeLabels: ['adobe'], official: ['adobe.com', 'adobesign.com'] },
];

export function brandsOwning(domain: string | null): Brand[] {
  return domain ? BRANDS.filter((b) => b.official.includes(domain)) : [];
}

// Common free email providers, for the Reply-To check (D-8) and the own-domain rule (D-21).
// Idea from Sublime Security's open rules (MIT), which keep a similar list; this one is short on purpose.
export const FREEMAIL: ReadonlySet<string> = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'yahoo.com', 'ymail.com', 'aol.com', 'icloud.com', 'me.com', 'mac.com',
  'proton.me', 'protonmail.com', 'gmx.com', 'gmx.net', 'gmx.de', 'mail.com',
  'yandex.com', 'yandex.ru', 'mail.ru', 'zoho.com', 'walla.co.il', 'walla.com',
]);

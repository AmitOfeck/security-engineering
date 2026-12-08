// Turns a crafted .eml fixture into the same MessageInput the Gmail adapter builds (D-29).
// postal-mime does the MIME decoding here, as Gmail's own getters do in production.
import { readFileSync } from 'node:fs';
import PostalMime from 'postal-mime';
import { cutHeaderBlock } from '../src/core/parse/headers';
import type { MessageInput } from '../src/core/types';

type PostalAddress = { name?: string; address?: string };

function format(address: PostalAddress | undefined): string {
  if (!address?.address) return '';
  return address.name ? `"${address.name}" <${address.address}>` : address.address;
}

export async function loadEml(name: string): Promise<MessageInput> {
  const raw = readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
  return emlToInput(raw);
}

export async function emlToInput(raw: string): Promise<MessageInput> {
  const mail = await PostalMime.parse(raw);
  return {
    headerBlock: cutHeaderBlock(raw),
    from: format(mail.from as PostalAddress | undefined),
    replyTo: (mail.replyTo ?? []).map((a) => format(a as PostalAddress)).join(', '),
    subject: mail.subject ?? '',
    html: mail.html ?? '',
    htmlTruncated: false,
    plain: mail.text ?? '',
    attachments: mail.attachments.map((a) => ({ name: a.filename ?? '', contentType: a.mimeType })),
  };
}

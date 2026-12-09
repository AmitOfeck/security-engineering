// The only file that calls GmailApp (D-19). It reads the open message with the narrow
// current-message scope and returns plain data. Attachment contents are never parsed or sent:
// getRawContent() loads the whole raw message once, attachments included, and it is cut to
// the header block before anything else looks at it (D-30).
import { MAX_HTML_CHARS } from '../core/context';
import { cutHeaderBlock } from '../core/parse/headers';
import type { MessageInput } from '../core/types';

export type GmailEvent = { gmail?: { messageId?: string; accessToken?: string } };

export function readMessage(event: GmailEvent): MessageInput {
  const messageId = event.gmail?.messageId;
  const accessToken = event.gmail?.accessToken;
  if (!messageId || !accessToken) throw new Error('missing message context');
  GmailApp.setCurrentMessageAccessToken(accessToken);
  const message = GmailApp.getMessageById(messageId);

  const html = message.getBody() ?? '';
  return {
    headerBlock: cutHeaderBlock(message.getRawContent()),
    from: message.getFrom() ?? '',
    replyTo: message.getReplyTo() ?? '',
    subject: message.getSubject() ?? '',
    html: html.slice(0, MAX_HTML_CHARS),
    htmlTruncated: html.length > MAX_HTML_CHARS,
    plain: html ? '' : (message.getPlainBody() ?? ''),
    // Name and declared type only; getBytes()/getDataAsString() are forbidden by lint.
    attachments: message.getAttachments().map((a) => ({ name: a.getName(), contentType: a.getContentType() })),
  };
}

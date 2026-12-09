import { buildContext, type Signal } from '../src/core/context';
import type { MessageInput, RuleId } from '../src/core/types';

/** A minimal MessageInput for unit cases that do not need a full .eml file. */
export function input(overrides: Partial<MessageInput> = {}): MessageInput {
  return {
    headerBlock: '',
    from: 'someone@example.com',
    replyTo: '',
    subject: '',
    html: '',
    htmlTruncated: false,
    plain: '',
    attachments: [],
    ...overrides,
  };
}

export const GMAIL_PASS = (domain: string): string =>
  `Authentication-Results: mx.google.com;\r\n dkim=pass header.i=@${domain};\r\n spf=pass smtp.mailfrom=a@${domain};\r\n dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=${domain}`;


/** Rule ids a signal reports for a message. */
export const rules = (signal: Signal, msg: MessageInput): RuleId[] => signal(buildContext(msg)).findings.map((f) => f.rule);
/** Points a signal reports for a message. */
export const points = (signal: Signal, msg: MessageInput): number[] => signal(buildContext(msg)).findings.map((f) => f.points);

// How the user's lists and history change one analysis (D-36, D-37, D-39, D-40).
// The blocklist can only add points; the allowlist can only drop the noisy link and wording findings,
// and only when Gmail verified the sender with DMARC. Nothing here gives negative points (D-5).
import type { Context } from '../context';
import { registrableDomain } from '../domain';
import type { Category, Finding, Info, MessageInput, Result } from '../types';
import { isNewDomain, type Scan } from './history';
import { matchEntry, senderOf } from './lists';
import type { UserData } from './stored';

/**
 * The noisy content checks a verified trusted sender skips (D-36, narrowed by D-50).
 * Attachments and hidden text are kept: they are the payload of a hijacked trusted account.
 */
export const TRUSTED_SKIP_CATEGORIES: ReadonlySet<Category> = new Set<Category>(['links', 'text']);

export const BLOCKED_POINTS = 70;

type Out = { findings: Finding[]; info: Info[] };

/** Why a matching allowlist entry was not applied, or null when Gmail verified the sender (D-36). */
function notVerifiedReason(ctx: Context): string | null {
  const auth = ctx.gmailAuth;
  if (!auth) return 'Gmail added no authentication result';
  if (auth.dmarc !== 'pass') return `DMARC result: ${auth.dmarc ?? 'none'}`;
  const verified = auth.headerFrom ? registrableDomain(auth.headerFrom) : null;
  const from = ctx.fromHost?.domain ?? null;
  if (!verified || verified !== from) return 'DMARC passed for a different domain';
  return null;
}

function listMatch(ctx: Context, user: UserData): { blocked: string | null; allowed: string | null } {
  const sender = senderOf(ctx.input.from);
  const blocked = sender ? matchEntry(user.blocklist, sender) : null;
  const allowed = sender && !blocked ? matchEntry(user.allowlist, sender) : null;
  return { blocked, allowed };
}

/**
 * True when the allowlist applies to this message: a trusted, not blocked sender that Gmail
 * verified (D-36). The AI layer sends nothing in that case, because its findings are in the wording category, which is skipped (D-50, D-57).
 */
export function trustedAndVerified(ctx: Context, user: UserData): boolean {
  return listMatch(ctx, user).allowed !== null && notVerifiedReason(ctx) === null;
}

export function applyUserLists(ctx: Context, user: MessageInput['user'], out: Out): Out {
  if (!user) return out;
  const info: Info[] = [...out.info];
  let findings = out.findings;
  if (user.unavailable) info.push({ rule: 'user.unavailable', evidence: [], source: 'user' });

  const { blocked, allowed } = listMatch(ctx, user);

  if (blocked) {
    findings = [
      ...findings,
      { category: 'user', rule: 'user.blocked', points: BLOCKED_POINTS, evidence: [{ kind: 'domain', value: blocked }], source: 'user' },
    ];
  } else if (allowed) {
    const reason = notVerifiedReason(ctx);
    if (reason === null) {
      findings = findings.filter((f) => !TRUSTED_SKIP_CATEGORIES.has(f.category));
      info.push({ rule: 'user.allowed', evidence: [{ kind: 'domain', value: allowed }], source: 'user' });
    } else {
      info.push({ rule: 'user.allowNotApplied', evidence: [{ kind: 'text', value: reason }], source: 'user' });
    }
  }

  const domain = ctx.fromHost?.domain ?? '';
  if (isNewDomain(user.history, domain, user.now)) info.push({ rule: 'user.newDomain', evidence: [], source: 'user' });
  return { findings, info };
}

/** The history entry for one analysis: exactly the four D-39 fields. */
export function scanFor(from: string, result: Result, now: number): Scan {
  const sender = senderOf(from);
  const domain = sender ? registrableDomain(sender.host) : null;
  return { t: now, d: domain ?? '', s: result.score, v: result.verdict };
}

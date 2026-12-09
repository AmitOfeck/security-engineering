// UserData -> what the settings, list and history screens show (D-41). Like viewModel.ts, every
// stored value passes through displayText() and defang() here, so the cards only map fields.
import { timeAgo } from '../user/history';
import { MAX_ENTRIES, MAX_ENTRY_LENGTH, listVersion, type ListName } from '../user/lists';
import type { UserData } from '../user/stored';
import { defang, displayText } from './text';
import { VERDICTS } from './viewModel';

const SHORT = 80;

/** Fixed notification texts for the callbacks; no entry or email value is ever put into one. */
export const NOTICES = {
  added: { block: 'Added to your blocklist.', allow: 'Added to your trusted senders.' },
  moved: { block: 'Added to your blocklist and removed from your trusted senders.', allow: 'Added to your trusted senders and removed from your blocklist.' },
  duplicate: 'Already on the list.',
  removed: 'Removed.',
  stale: 'The list changed in another tab. It has been reloaded; try again.',
  busy: 'Another change is being saved. Try again.',
  saveFailed: 'Could not save the change. Try again.',
  historyCleared: 'Scan history cleared.',
  aiOn: 'AI analysis is on. It applies to the next email you open.',
  aiOff: 'AI analysis is off. Nothing is sent to the AI provider.',
  noSender: 'This sender cannot be added to a list.',
  failed: 'Something went wrong. Nothing was changed.',
} as const;

export const UNAVAILABLE = 'Your lists or scan history could not be read. Changes may not be saved.';

export const AI_HELP =
  'When on, the visible text of each email you open is sent to the Google Gemini API to find requests and pressure that the keyword checks miss. Before sending, hidden text is removed, links are cut to their domain, and addresses, codes and long numbers are masked. The sender, headers and attachments are never sent. AI findings are capped and weak: they can never decide a verdict alone. This test build uses the free tier, where Google may use the text to improve its products and people may review it: use it only with test mail.';

export type SettingsView = {
  block: string;
  allow: string;
  history: string;
  intro: string;
  /** The AI switch (spec 4, D-57): its state and the fixed text that says what is sent, and where. */
  aiOn: boolean;
  aiLabel: string;
  aiHelp: string;
  unavailable: string | null;
};

export function toSettingsView(user: UserData): SettingsView {
  return {
    block: `Blocklist (${user.blocklist.length})`,
    allow: `Trusted senders (${user.allowlist.length})`,
    history: `Scan history (${user.history.length})`,
    intro:
      'Blocked senders are always shown as Likely malicious. Trusted senders skip the link and wording checks, but only when Gmail verifies them (DMARC pass).',
    aiOn: user.aiEnabled,
    aiLabel: 'AI analysis (off by default)',
    aiHelp: AI_HELP,
    unavailable: user.unavailable ? UNAVAILABLE : null,
  };
}

export type ListView = {
  list: ListName;
  title: string;
  help: string;
  /** Escaped and defanged entries, in stored order; the position is the Remove parameter (D-41). */
  entries: string[];
  /** Fingerprint of the stored list, sent with Remove so a stale card is refused (D-41). */
  version: string;
  emptyText: string | null;
  countText: string;
  full: boolean;
  unavailable: string | null;
};

const LISTS: Record<ListName, { title: string; help: string }> = {
  block: {
    title: 'Blocklist',
    help: 'Mail from these addresses or domains is always shown as Likely malicious. A domain also covers its subdomains.',
  },
  allow: {
    title: 'Trusted senders',
    help: 'Mail from these addresses or domains skips the link and wording checks when Gmail verifies the sender (DMARC pass). Sender, attachment and hidden-text checks always run.',
  },
};

export function toListView(list: ListName, user: UserData): ListView {
  const entries = list === 'block' ? user.blocklist : user.allowlist;
  return {
    list,
    title: LISTS[list].title,
    help: LISTS[list].help,
    // Full length (entries are at most 128 characters), so two long entries never look the same.
    entries: entries.map((e) => displayText(defang(e), MAX_ENTRY_LENGTH + 8)),
    version: listVersion(entries),
    emptyText: entries.length === 0 ? 'The list is empty.' : null,
    countText: `${entries.length} of ${MAX_ENTRIES} entries`,
    full: entries.length >= MAX_ENTRIES,
    unavailable: user.unavailable ? UNAVAILABLE : null,
  };
}

export type HistoryView = {
  rows: { label: string; text: string }[];
  emptyText: string | null;
  note: string;
  unavailable: string | null;
};

export function toHistoryView(user: UserData, now: number): HistoryView {
  return {
    rows: user.history.map((h) => ({
      label: timeAgo(h.t, now),
      text: `${h.d ? displayText(defang(h.d), SHORT) : '(unknown sender)'} — ${h.s} / 100, ${VERDICTS[h.v]}`,
    })),
    emptyText: user.history.length === 0 ? 'No scans yet.' : null,
    note: 'Only the time, the sender domain, the score and the verdict of your last 20 scans are kept. Never the subject, the text or the address.',
    unavailable: user.unavailable ? UNAVAILABLE : null,
  };
}

// Callback entry points for the user controls (D-40, D-41), plus the result card that both the
// contextual trigger and the Block and Trust buttons build. Every callback runs behind guard(), so
// an exception becomes a fixed notification, and the log line holds only the stage and error class.
import { AI_FIELD, listButtons, renderHistory, renderList, renderSettings, respond, ENTRY_FIELD } from './card/settings';
import { renderResult } from './card/render';
import { planAi } from './core/ai/run';
import { analyze } from './core/analyze';
import { buildContext } from './core/context';
import { guard } from './core/guard';
import { planLookups } from './core/lookup/plan';
import { failedLookups } from './core/lookup/run';
import type { AiResult, Lookups, MessageInput, Result } from './core/types';
import { trustedAndVerified } from './core/user/apply';
import { applyEdit, parseIndex, parseListName, parseVersion, type Edit } from './core/user/edits';
import { senderEntry, type ListName } from './core/user/lists';
import { parseUserData, type UserData } from './core/user/stored';
import { NOTICES, toHistoryView, toListView, toSettingsView } from './core/view/settingsView';
import { toViewModel } from './core/view/viewModel';
import { readMessage, type GmailEvent } from './gmail/adapter';
import { lookUp } from './net/adapter';
import { askAi } from './net/ai';
import { readGeminiKey, readStored, readUrlhausKey, withUserLock, writeStored } from './storage/userStore';

type Card = GoogleAppsScript.Card_Service.Card;
type ActionResponse = GoogleAppsScript.Card_Service.ActionResponse;

/** The parts of an action event we read. All of it is untrusted (D-41). */
export type ActionEvent = GmailEvent & {
  commonEventObject?: {
    parameters?: Record<string, string>;
    formInputs?: Record<string, { stringInputs?: { value?: string[] } }>;
  };
};

export const log = (line: string): void => console.error(line);

const param = (e: ActionEvent, name: string): string | undefined => e.commonEventObject?.parameters?.[name];
const field = (e: ActionEvent, name: string): string => e.commonEventObject?.formInputs?.[name]?.stringInputs?.value?.[0] ?? '';
const failed = (): ActionResponse => respond(null, 'update', NOTICES.failed);

export function loadUser(): UserData {
  return parseUserData(readStored());
}

/**
 * Domain age and URLhaus (spec 2), run before analysis. A failure here must never hide the local
 * findings (TH-18): failures inside the batch are already "unavailable" lines, and this catch
 * covers the rest (for example a missing permission) by marking every planned lookup unavailable.
 */
function lookUpSafely(input: MessageInput): Lookups | undefined {
  const plan = planLookups(input);
  try {
    return lookUp(plan, readUrlhausKey());
  } catch (err) {
    log(JSON.stringify({ stage: 'lookup', error: err instanceof Error ? err.name : typeof err }));
    return failedLookups(plan, Date.now());
  }
}

/**
 * The AI layer (spec 4), run after the lookups. Off by default: then nothing is built or sent (D-10).
 * Any failure, a missing permission included, gives "AI analysis unavailable" and the no-AI result.
 */
function askAiSafely(input: MessageInput, ctx: ReturnType<typeof buildContext>, user: UserData, messageId: string | undefined): AiResult | undefined {
  const plan = planAi(ctx, user.aiEnabled, trustedAndVerified(ctx, user), messageId);
  if (plan.kind !== 'send') return plan.kind === 'skippedTrusted' ? { status: 'skippedTrusted' } : undefined;
  try {
    return askAi(plan, readGeminiKey());
  } catch (err) {
    log(JSON.stringify({ stage: 'ai', error: err instanceof Error ? err.name : typeof err }));
    return { status: 'unavailable', sentChars: Array.from(plan.text).length };
  }
}

/** Look up domains, ask the AI if it is on, analyze with the user's lists, and build the result card. */
export function resultCard(input: MessageInput, user: UserData, now: number, messageId?: string): { card: Card; result: Result } {
  const lookups = lookUpSafely(input);
  // Parsed once: the AI step and the analysis read the same context (the HTML can be 1,000,000 characters, D-30).
  const ctx = buildContext({ ...input, user: { ...user, now } });
  const ai = askAiSafely(input, ctx, user, messageId);
  const full: MessageInput = { ...input, ...(lookups ? { lookups } : {}), ...(ai ? { ai } : {}), user: { ...user, now } };
  const result = analyze(full, undefined, ctx);
  return { card: renderResult(toViewModel(result), listButtons(senderEntry(input.from) !== null)), result };
}

/**
 * Reads the lists again under the user lock, applies the edit, writes the changed keys.
 * Returns the notice to show; the lists are re-read afterwards for the next card.
 */
function edit(change: Edit): { notice: string; refresh: boolean } {
  const done = withUserLock(() => {
    const raw = readStored();
    if (raw === null) return { notice: NOTICES.saveFailed, refresh: false };
    const outcome = applyEdit(parseUserData(raw), change);
    if (outcome.write) {
      try {
        writeStored(outcome.write);
      } catch {
        return { notice: NOTICES.saveFailed, refresh: false };
      }
    }
    return { notice: outcome.notice, refresh: outcome.refresh };
  });
  return done ? done.value : { notice: NOTICES.busy, refresh: false };
}

export function onOpenSettings(): ActionResponse {
  return guard(() => respond(renderSettings(toSettingsView(loadUser())), 'push'), failed, log);
}

export function onOpenList(e: ActionEvent): ActionResponse {
  return guard(
    () => {
      const list = parseListName(param(e, 'list'));
      return list ? respond(renderList(toListView(list, loadUser())), 'push') : failed();
    },
    failed,
    log,
  );
}

function listChange(list: ListName | null, change: (list: ListName) => Edit): ActionResponse {
  if (!list) return failed();
  const { notice, refresh } = edit(change(list));
  // Nothing changed (a rejected or duplicate entry): keep the card, so the typed text stays.
  if (!refresh) return respond(null, 'update', notice);
  const user = loadUser();
  return respond(renderList(toListView(list, user)), 'update', notice, renderSettings(toSettingsView(user)));
}

export function onAddEntry(e: ActionEvent): ActionResponse {
  return guard(() => listChange(parseListName(param(e, 'list')), (list) => ({ kind: 'add', list, text: field(e, ENTRY_FIELD) })), failed, log);
}

export function onRemoveEntry(e: ActionEvent): ActionResponse {
  return guard(
    () =>
      listChange(parseListName(param(e, 'list')), (list) => ({
        kind: 'remove',
        list,
        index: parseIndex(param(e, 'index')),
        version: parseVersion(param(e, 'version')),
      })),
    failed,
    log,
  );
}

export function onOpenHistory(): ActionResponse {
  return guard(() => respond(renderHistory(toHistoryView(loadUser(), Date.now())), 'push'), failed, log);
}

export function onClearHistory(): ActionResponse {
  return guard(
    () => {
      const { notice } = edit({ kind: 'clearHistory' });
      const user = loadUser();
      return respond(renderHistory(toHistoryView(user, Date.now())), 'update', notice, renderSettings(toSettingsView(user)));
    },
    failed,
    log,
  );
}

/** Block or Trust from the result card. The sender is read again from the open message (D-41). */
function addSender(e: ActionEvent, list: ListName): ActionResponse {
  const input = readMessage(e);
  const entry = senderEntry(input.from);
  if (!entry) return respond(null, 'update', NOTICES.noSender);
  const { notice } = edit({ kind: 'add', list, text: entry });
  // Re-analysis after a list change is not recorded in the history (D-39).
  return respond(resultCard(input, loadUser(), Date.now(), e.gmail?.messageId).card, 'update', notice);
}

export function onBlockSender(e: ActionEvent): ActionResponse {
  return guard(() => addSender(e, 'block'), failed, log);
}

export function onTrustSender(e: ActionEvent): ActionResponse {
  return guard(() => addSender(e, 'allow'), failed, log);
}

/** The Settings screen's AI switch (D-57). Only the switch's own field is read: "on" or absent. */
export function onSetAi(e: ActionEvent): ActionResponse {
  return guard(
    () => {
      const { notice } = edit({ kind: 'setAi', on: field(e, AI_FIELD) === 'on' });
      return respond(renderSettings(toSettingsView(loadUser())), 'update', notice);
    },
    failed,
    log,
  );
}

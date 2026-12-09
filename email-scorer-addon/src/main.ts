// Trigger entry points. Every exception becomes the error card, never a score (D-6), and the
// log line holds only the stage and the error class, never message content or list entries.
import { loadUser, log, resultCard } from './actions';
import { renderError, renderHomepage } from './card/render';
import { renderSettings, respondUniversal } from './card/settings';
import { guard } from './core/guard';
import { scanFor } from './core/user/apply';
import { recordScan } from './core/user/history';
import { parseUserData } from './core/user/stored';
import { toSettingsView } from './core/view/settingsView';
import { readMessage, type GmailEvent } from './gmail/adapter';
import { readStored, withUserLock, writeStored } from './storage/userStore';

type Card = GoogleAppsScript.Card_Service.Card;

/** History is not worth delaying the result card for: if another tab holds the lock, skip it. */
const HISTORY_LOCK_WAIT_MS = 300;

export {
  onAddEntry,
  onBlockSender,
  onClearHistory,
  onOpenHistory,
  onOpenList,
  onOpenSettings,
  onRemoveEntry,
  onSetAi,
  onTrustSender,
} from './actions';

export function onHomepage(): Card {
  return guard(() => renderHomepage(), renderError, log);
}

export function onGmailMessage(event: GmailEvent): Card {
  return guard(
    (stage) => {
      stage.current = 'read';
      const input = readMessage(event);
      stage.current = 'storage';
      const user = loadUser(); // never throws; unreadable storage gives empty lists and a note (D-40)
      const now = Date.now();
      stage.current = 'analyze';
      const { card, result } = resultCard(input, user, now, event.gmail?.messageId);
      stage.current = 'history';
      recordHistory(scanFor(input.from, result, now));
      return card;
    },
    renderError,
    log,
  );
}

/** The add-on menu's "Settings" item (universal action, D-41). */
export function onSettings(): GoogleAppsScript.Card_Service.UniversalActionResponse {
  return guard(
    () => respondUniversal(renderSettings(toSettingsView(loadUser()))),
    () => respondUniversal(renderError()),
    log,
  );
}

/**
 * Adds this scan to the history (D-39). A busy lock, unreadable storage or a failed write skips
 * the entry: history must never stop the result card from showing.
 */
function recordHistory(scan: ReturnType<typeof scanFor>): void {
  guard(
    (stage) => {
      stage.current = 'history';
      return withUserLock(() => {
        const raw = readStored();
        if (raw === null) return;
        writeStored({ history: JSON.stringify(recordScan(parseUserData(raw).history, scan)) });
      }, HISTORY_LOCK_WAIT_MS);
    },
    () => null,
    log,
  );
}

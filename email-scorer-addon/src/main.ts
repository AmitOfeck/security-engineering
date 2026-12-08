// Trigger entry points. Every exception is caught here and shown as an error card,
// never as a score (D-6). The log line holds no message content (addon-code standard).
import { renderError, renderHomepage, renderPlaceholder } from './card/render';

type Card = GoogleAppsScript.Card_Service.Card;

function guarded(stage: string, run: () => Card): Card {
  try {
    return run();
  } catch (err) {
    // Only the stage and the error class: the message text may quote email content.
    console.error(JSON.stringify({ stage, error: err instanceof Error ? err.name : 'unknown' }));
    return renderError();
  }
}

export function onHomepage(): Card {
  return guarded('homepage', renderHomepage);
}

export function onGmailMessage(): Card {
  return guarded('message', renderPlaceholder);
}

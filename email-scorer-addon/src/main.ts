// Trigger entry points. Every exception becomes the error card, never a score (D-6), and the
// log line holds only the stage and the error class, never message content.
import { renderError, renderHomepage, renderResult } from './card/render';
import { analyze } from './core/analyze';
import { guard } from './core/guard';
import { toViewModel } from './core/view/viewModel';
import { readMessage, type GmailEvent } from './gmail/adapter';

type Card = GoogleAppsScript.Card_Service.Card;

const log = (line: string): void => console.error(line);

export function onHomepage(): Card {
  return guard(() => renderHomepage(), renderError, log);
}

export function onGmailMessage(event: GmailEvent): Card {
  return guard(
    (stage) => {
      stage.current = 'read';
      const input = readMessage(event);
      stage.current = 'analyze';
      const result = analyze(input);
      stage.current = 'render';
      return renderResult(toViewModel(result));
    },
    renderError,
    log,
  );
}

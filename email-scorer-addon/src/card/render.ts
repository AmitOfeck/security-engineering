// The only file that calls CardService (D-19). It maps view-model fields to widgets one to one.
// Every string it receives is either a fixed template or was escaped by the view-model; it builds
// no text from email data. The only actions are the fixed list buttons from settings.ts, which
// carry no email data, so nothing from the email is clickable (D-28, D-41).
import type { ViewModel } from '../core/view/viewModel';
import { CALLBACKS } from './settings';

type Card = GoogleAppsScript.Card_Service.Card;

const TITLE = 'Email Scorer';
const VERDICT_COLORS = { none: '#188038', suspicious: '#b06000', malicious: '#c5221f' } as const;

function header(subtitle: string): GoogleAppsScript.Card_Service.CardHeader {
  return CardService.newCardHeader().setTitle(TITLE).setSubtitle(subtitle);
}

function paragraph(text: string): GoogleAppsScript.Card_Service.TextParagraph {
  return CardService.newTextParagraph().setText(text);
}

function decorated(topLabel: string, text: string): GoogleAppsScript.Card_Service.DecoratedText {
  // Top labels are plain text and only ever hold fixed strings; email data goes in `text`.
  return CardService.newDecoratedText().setTopLabel(topLabel).setText(text).setWrapText(true);
}

export function renderResult(vm: ViewModel, lists?: GoogleAppsScript.Card_Service.CardSection): Card {
  const builder = CardService.newCardBuilder().setHeader(header(vm.verdictText));

  const summary = CardService.newCardSection().addWidget(
    decorated('Score', `${vm.scoreText} \u2014 <font color="${VERDICT_COLORS[vm.verdict]}"><b>${vm.verdictText}</b></font>`),
  );
  if (vm.overrideText) summary.addWidget(paragraph(vm.overrideText));
  builder.addSection(summary);

  if (vm.reasons.length > 0) {
    const reasons = CardService.newCardSection().setHeader('Why');
    for (const reason of vm.reasons) reasons.addWidget(decorated(reason.label, reason.text));
    if (vm.moreText) reasons.addWidget(paragraph(vm.moreText));
    builder.addSection(reasons);
  }

  if (vm.nextSteps.length > 0) {
    builder.addSection(CardService.newCardSection().setHeader('What to do next').addWidget(paragraph(vm.nextSteps.join('<br>'))));
  }

  const details = CardService.newCardSection().setHeader('Checked and not checked');
  for (const line of vm.info) details.addWidget(paragraph(line));
  details.addWidget(paragraph(vm.notChecked));
  details.addWidget(paragraph(`<i>${vm.footer}</i>`));
  builder.addSection(details);
  if (lists) builder.addSection(lists);

  return builder.build();
}

export function renderHomepage(): Card {
  return CardService.newCardBuilder()
    .setHeader(header('Phishing and spoofing checks'))
    .addSection(
      CardService.newCardSection()
        .addWidget(paragraph('Open an email to analyze it.'))
        .addWidget(
          CardService.newButtonSet().addButton(
            CardService.newTextButton().setText('Settings').setOnClickAction(CardService.newAction().setFunctionName(CALLBACKS.openSettings)),
          ),
        ),
    )
    .build();
}

export function renderError(): Card {
  return CardService.newCardBuilder()
    .setHeader(header('Could not analyze this email'))
    .addSection(
      CardService.newCardSection().addWidget(
        paragraph('<b>Could not analyze this email.</b><br>This is not a safety result. Treat the email with care.'),
      ),
    )
    .build();
}

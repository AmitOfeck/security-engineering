// The only file that calls CardService (D-19). It maps fixed text to widgets and makes no decisions.

const TITLE = 'Email Scorer';

function header(subtitle: string): GoogleAppsScript.Card_Service.CardHeader {
  return CardService.newCardHeader().setTitle(TITLE).setSubtitle(subtitle);
}

function paragraph(text: string): GoogleAppsScript.Card_Service.TextParagraph {
  return CardService.newTextParagraph().setText(text);
}

export function renderHomepage(): GoogleAppsScript.Card_Service.Card {
  return CardService.newCardBuilder()
    .setHeader(header('Phishing and spoofing checks'))
    .addSection(CardService.newCardSection().addWidget(paragraph('Open an email to analyze it.')))
    .build();
}

export function renderError(): GoogleAppsScript.Card_Service.Card {
  return CardService.newCardBuilder()
    .setHeader(header('Could not analyze this email'))
    .addSection(
      CardService.newCardSection().addWidget(
        paragraph('<b>Could not analyze this email.</b><br>This is not a safety result. Treat the email with care.'),
      ),
    )
    .build();
}

export function renderPlaceholder(): GoogleAppsScript.Card_Service.Card {
  return CardService.newCardBuilder()
    .setHeader(header('Analysis'))
    .addSection(CardService.newCardSection().addWidget(paragraph('Analysis is not built yet.')))
    .build();
}

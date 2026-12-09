// Settings, list and history screens (D-41). Like render.ts, this file only maps view-model fields
// to widgets. Action parameters hold only a list name, a position and a list fingerprint, never a list value
// or anything from the email (D-28, D-41).
import type { HistoryView, ListView, SettingsView } from '../core/view/settingsView';

type Card = GoogleAppsScript.Card_Service.Card;
type ActionResponse = GoogleAppsScript.Card_Service.ActionResponse;

/** Names of the global callback stubs that build.mjs creates. */
export const CALLBACKS = {
  openSettings: 'onOpenSettings',
  openList: 'onOpenList',
  addEntry: 'onAddEntry',
  removeEntry: 'onRemoveEntry',
  openHistory: 'onOpenHistory',
  clearHistory: 'onClearHistory',
  blockSender: 'onBlockSender',
  trustSender: 'onTrustSender',
  setAi: 'onSetAi',
} as const;

/** The AI switch's form field; its value is "on" only while the switch is selected (D-56). */
export const AI_FIELD = 'ai';

export const ENTRY_FIELD = 'entry';

const TITLE = 'Email Scorer';

function action(name: string, parameters: Record<string, string> = {}): GoogleAppsScript.Card_Service.Action {
  return CardService.newAction().setFunctionName(name).setParameters(parameters);
}

function button(text: string, name: string, parameters?: Record<string, string>): GoogleAppsScript.Card_Service.TextButton {
  return CardService.newTextButton().setText(text).setOnClickAction(action(name, parameters));
}

function paragraph(text: string): GoogleAppsScript.Card_Service.TextParagraph {
  return CardService.newTextParagraph().setText(text);
}

function card(subtitle: string): GoogleAppsScript.Card_Service.CardBuilder {
  return CardService.newCardBuilder().setHeader(CardService.newCardHeader().setTitle(TITLE).setSubtitle(subtitle));
}

/** The buttons under a result: Block and Trust only when the sender gives a valid entry. */
export function listButtons(withSender: boolean): GoogleAppsScript.Card_Service.CardSection {
  const set = CardService.newButtonSet();
  if (withSender) {
    set.addButton(button('Block sender', CALLBACKS.blockSender));
    set.addButton(button('Trust sender', CALLBACKS.trustSender));
  }
  set.addButton(button('Settings', CALLBACKS.openSettings));
  return CardService.newCardSection().setHeader('Your lists').addWidget(set);
}

export function renderSettings(v: SettingsView): Card {
  const section = CardService.newCardSection().addWidget(paragraph(v.intro));
  if (v.unavailable) section.addWidget(paragraph(`<b>${v.unavailable}</b>`));
  section.addWidget(
    CardService.newButtonSet()
      .addButton(button(v.block, CALLBACKS.openList, { list: 'block' }))
      .addButton(button(v.allow, CALLBACKS.openList, { list: 'allow' }))
      .addButton(button(v.history, CALLBACKS.openHistory)),
  );
  // Spec 4: the AI switch (D-10 safeguard 1, D-56). Its action carries no parameters.
  const ai = CardService.newCardSection()
    .setHeader('AI analysis')
    .addWidget(
      CardService.newDecoratedText()
        .setText(v.aiLabel)
        .setWrapText(true)
        .setSwitchControl(
          CardService.newSwitch()
            .setFieldName(AI_FIELD)
            .setValue('on')
            .setSelected(v.aiOn)
            .setOnChangeAction(action(CALLBACKS.setAi)),
        ),
    )
    .addWidget(paragraph(v.aiHelp));
  return card('Settings').addSection(section).addSection(ai).build();
}

export function renderList(v: ListView): Card {
  const intro = CardService.newCardSection().addWidget(paragraph(v.help));
  if (v.unavailable) intro.addWidget(paragraph(`<b>${v.unavailable}</b>`));

  const entries = CardService.newCardSection().setHeader(v.countText);
  if (v.emptyText) entries.addWidget(paragraph(v.emptyText));
  v.entries.forEach((text, i) => {
    entries.addWidget(
      CardService.newDecoratedText()
        .setText(text)
        .setWrapText(true)
        .setButton(button('Remove', CALLBACKS.removeEntry, { list: v.list, index: String(i), version: v.version })),
    );
  });

  const add = CardService.newCardSection().setHeader('Add');
  if (v.full) {
    add.addWidget(paragraph('The list is full. Remove an entry to add another.'));
  } else {
    add.addWidget(
      CardService.newTextInput().setFieldName(ENTRY_FIELD).setTitle('Email address or domain').setHint('name@example.com or example.com'),
    );
    add.addWidget(CardService.newButtonSet().addButton(button('Add', CALLBACKS.addEntry, { list: v.list })));
  }
  return card(v.title).addSection(intro).addSection(entries).addSection(add).build();
}

export function renderHistory(v: HistoryView): Card {
  const rows = CardService.newCardSection().addWidget(paragraph(v.note));
  if (v.unavailable) rows.addWidget(paragraph(`<b>${v.unavailable}</b>`));
  if (v.emptyText) rows.addWidget(paragraph(v.emptyText));
  for (const row of v.rows) {
    rows.addWidget(CardService.newDecoratedText().setTopLabel(row.label).setText(row.text).setWrapText(true));
  }
  const builder = card('Scan history').addSection(rows);
  if (v.rows.length > 0) {
    builder.addSection(CardService.newCardSection().addWidget(CardService.newButtonSet().addButton(button('Clear history', CALLBACKS.clearHistory))));
  }
  return builder.build();
}

/**
 * A card change plus an optional notification. `push` opens a new screen; `update` replaces this
 * one. With `parent`, the screen below is replaced too, so Settings shows fresh counts when the
 * user goes back (pop, update the parent, push the new screen again).
 */
export function respond(next: Card | null, mode: 'push' | 'update', notice?: string, parent?: Card): ActionResponse {
  const builder = CardService.newActionResponseBuilder();
  if (next) {
    const nav = CardService.newNavigation();
    if (mode === 'push') nav.pushCard(next);
    else if (parent) nav.popCard().updateCard(parent).pushCard(next);
    else nav.updateCard(next);
    builder.setNavigation(nav);
  }
  if (notice) builder.setNotification(CardService.newNotification().setText(notice));
  return builder.build();
}

export function respondUniversal(next: Card): GoogleAppsScript.Card_Service.UniversalActionResponse {
  return CardService.newUniversalActionResponseBuilder().displayAddOnCards([next]).build();
}

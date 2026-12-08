/**
 * Scope test (throwaway spike).
 *
 * Question: with ONLY the narrow add-on scopes in appsscript.json
 * (gmail.addons.execute + gmail.addons.current.message.readonly),
 * can the add-on read everything the six signals need from the open message?
 *
 * The card shows only whether each call worked, plus Gmail's own
 * authentication results. It never displays the message body, subject,
 * addresses or file names, and logs nothing about the message.
 */

function onGmailMessage(e) {
  GmailApp.setCurrentMessageAccessToken(e.gmail.accessToken);
  const msg = GmailApp.getMessageById(e.gmail.messageId);

  const section = CardService.newCardSection().setHeader('Can we read it?');

  // Signal 1 needs the raw headers; signals 2-3 need From and Reply-To.
  const raw = tryCall(section, 'getRawContent()', () => {
    const r = msg.getRawContent();
    return { value: r, note: r.length + ' characters' };
  });
  tryCall(section, 'getHeader("Authentication-Results")', () => {
    const h = msg.getHeader('Authentication-Results');
    return { note: h ? 'returned a value' : 'returned empty' };
  });
  tryCall(section, 'getFrom() / getReplyTo()', () => {
    msg.getFrom();
    msg.getReplyTo();
    return { note: 'ok' };
  });
  // Signals 4 and 6 need the body.
  tryCall(section, 'getBody()', () => {
    return { note: msg.getBody().length + ' characters of HTML' };
  });
  // Signal 5 needs attachment names and types (content is never read).
  tryCall(section, 'getAttachments()', () => {
    return { note: msg.getAttachments().length + ' attachment(s)' };
  });

  const card = CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Scope Test'))
    .addSection(section);

  if (raw) {
    card.addSection(authResultsSection(raw));
  }
  return card.build();
}

/** Runs one call and adds an OK/FAILED line to the section. Returns the value on success. */
function tryCall(section, label, fn) {
  try {
    const result = fn();
    section.addWidget(line('OK', label, result.note));
    return result.value;
  } catch (err) {
    section.addWidget(line('FAILED', label, String(err.message).slice(0, 300)));
    return null;
  }
}

/**
 * Lists every Authentication-Results header in the message, top first,
 * with the server that wrote it (the "authserv-id") and its spf/dkim/dmarc results.
 * Answers open question 2: is Gmail's id always exactly "mx.google.com"?
 */
function authResultsSection(raw) {
  const section = CardService.newCardSection().setHeader('Authentication-Results headers (top first)');
  const headers = parseHeaders(raw).filter(h => h.name.toLowerCase() === 'authentication-results');

  if (headers.length === 0) {
    section.addWidget(CardService.newTextParagraph().setText('None found.'));
    return section;
  }
  headers.forEach((h, i) => {
    const authservId = h.value.split(';')[0].trim();
    const pick = key => (new RegExp('\\b' + key + '=([a-z]+)', 'i').exec(h.value) || [])[1] || '-';
    const policy = (/\bp=([a-z]+)/i.exec(h.value) || [])[1] || '-';
    section.addWidget(CardService.newDecoratedText()
      .setTopLabel('#' + (i + 1) + '  written by: ' + escapeText(authservId.slice(0, 80)))
      .setText('spf=' + escapeText(pick('spf')) + '  dkim=' + escapeText(pick('dkim')) +
               '  dmarc=' + escapeText(pick('dmarc')) + '  p=' + escapeText(policy))
      .setWrapText(true));
  });
  return section;
}

/** Splits the header block (everything before the first blank line) into unfolded name/value pairs. */
function parseHeaders(raw) {
  const block = raw.split(/\r?\n\r?\n/)[0];
  const unfolded = block.replace(/\r?\n[ \t]+/g, ' ');
  return unfolded.split(/\r?\n/).map(lineText => {
    const i = lineText.indexOf(':');
    return i > 0 ? { name: lineText.slice(0, i).trim(), value: lineText.slice(i + 1).trim() } : null;
  }).filter(Boolean);
}

function line(status, label, note) {
  return CardService.newDecoratedText()
    .setTopLabel(status)
    .setText(escapeText(label))
    .setBottomLabel(escapeText(note || ''))
    .setWrapText(true);
}

/** Card text accepts a little HTML, so escape anything that came from the message. */
function escapeText(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

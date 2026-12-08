# Spike: can the narrow scope read what we need?

A throwaway test add-on. It answers the two open questions in `../../agent-os/product/research/signals.md` before any real code is written:

1. Do `getRawContent()` and `getHeader()` work with **only** the narrow add-on scopes? Google's reference pages list the full-mailbox scope (`https://mail.google.com/`) for them; a public add-on uses them with the narrow scope. Signal 1 (sender authentication, decision D-2) depends on the answer.
2. Is the server id in Gmail's own `Authentication-Results` header always exactly `mx.google.com`?

It also checks the calls the other signals need: `getFrom()`/`getReplyTo()`, `getBody()`, `getAttachments()`.

## What it requests and shows
- Scopes, set explicitly in `appsscript.json` so Apps Script cannot add more on its own:
  - `gmail.addons.execute`: lets the add-on run inside Gmail.
  - `gmail.addons.current.message.readonly`: read only the message that is open, only while it is open.
- The card shows OK or FAILED per call, and for each `Authentication-Results` header: which server wrote it and the spf, dkim, dmarc and policy results.
- It never shows the body, subject, addresses or file names, and logs nothing about the message.

## Run it (about 10 minutes)
1. Go to <https://script.google.com> and click **New project**. Name it `Scope Test`.
2. Open **Project Settings** (gear icon) and tick **Show "appsscript.json" manifest file in editor**.
3. Back in **Editor**, open `appsscript.json` and replace its content with this folder's `appsscript.json`.
4. Open `Code.gs` and replace its content with this folder's `Code.gs`. Save.
5. Click **Deploy → Test deployments**. Under application type choose **Google Workspace Add-on**, then click **Install**. Close the dialog.
6. Open Gmail in the browser and refresh the page. Open any email. In the right-hand side panel, click the add-on's shield icon.
7. Click **Authorize access**. **Check the consent screen:** it should list only "run as a Gmail add-on" and "view your email messages when the add-on is running". If it asks to read, send or delete all your email, stop and note it: the manifest is not being respected.
8. Open each of the emails below and note what the card shows.

## Emails to open
| # | Email type | Why |
|---|-----------|-----|
| A | A normal personal mail from a Gmail address | Baseline |
| B | A newsletter or marketing mail | Usually has a different Reply-To and tracking links |
| C | A mail that was forwarded to you, or came through a mailing list or Google Group | Authentication often fails legitimately |
| D | A mail with an attachment | Tests `getAttachments()` |
| E | A mail from your work domain, if you have one | Checks the server id on Workspace mail |
| F | A mail in Spam, if any | Most likely to show failures |

## Results
Run on 2026-12-08 in a personal `@gmail.com` account. Only statuses were recorded, no message content.

| # | Email type | getRawContent | getHeader | getFrom/ReplyTo | getBody | getAttachments | Header #1 written by | Other auth headers? |
|---|---|---|---|---|---|---|---|---|
| A | Personal Gmail sender (forwarded mail) | OK | OK | OK | OK | OK (0) | `mx.google.com` (dmarc=pass, p=none) | No |
| B | Newsletter | OK | OK | OK | OK | OK (0) | `mx.google.com` (dmarc=pass, p=reject) | No |
| C | Forwarded mail | Same mail as A | | | | | | |
| D | Receipt with a PDF attachment | OK | OK | OK | OK | OK (1) | `mx.google.com` (dmarc=pass, p=reject) | No |
| E | Company recruiting mail (work-domain stand-in) | OK | OK | OK | OK | OK (0) | `mx.google.com` (dmarc=pass, p=quarantine) | No |
| F | Mail in Spam | **Add-on did not run** | | | | | | |

Consent screen showed only the two narrow permissions: **yes** ("view your email messages when the add-on is running" and "run as a Gmail add-on").

### What we learned
- **Question 1 answered: yes.** `getRawContent()` and `getHeader()` work with only the narrow scopes. The full-mailbox scope is not needed.
- **Question 2: `mx.google.com` in every tested mail.** Only one `Authentication-Results` header appeared each time. We did not see a forged extra copy, so the parser still must take only the topmost one.
- **New finding: Gmail does not run add-ons on mail in Spam.** The panel stays on its empty "open an email" screen. Gmail already warns about those mails, but the add-on cannot score them. This goes in the known limitations.
- Not covered: a real Workspace work domain and a mailing-list mail. The account has neither.

## Clean up
In the Apps Script project: **Deploy → Test deployments → Uninstall**. Then delete the project. Revoke access at <https://myaccount.google.com/permissions> if it is listed.

## What the result decides
- **All OK with the narrow scope:** D-2 stands as written, and the final add-on requests only the narrow scope (open decision O6).
- **`getRawContent` FAILED:** we need either the full-mailbox scope (`https://mail.google.com/`, a Restricted scope, which breaks least privilege) or a different source for authentication results. This becomes a new decision.
- **Header #1 is not always `mx.google.com`:** the parser must match Gmail's id more broadly (for example any `*.google.com` id on the topmost header). D-2 gets updated.

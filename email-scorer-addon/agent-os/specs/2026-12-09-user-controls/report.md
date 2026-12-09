# Report: Add-on spec 3, user controls

Date: 2026-12-09. Branch: `spec/addon-3-user-controls`.

## Summary

- **Built:** a personal blocklist, a trusted-senders list (allowlist), a scan history of the last 20 scans, and the screens to manage them. The result card also gets "Block sender", "Trust sender" and "Settings" buttons. Everything is stored per user in `UserProperties`, through one small adapter (`src/storage/userStore.ts`).
- **Result:** 20 of 21 acceptance criteria pass with test or Gmail evidence. AC-4 passes in tests but was not seen in Gmail, and AC-20 passes in tests while the consent screen itself was not seen. None fails.
- **Code review:** 6 findings, all fixed. One was a security bug: a blocked sender could escape the blocklist with an unusual address (own commit `a0eee6e`).
- **Gmail check:** found one more bug, stale counts on the Settings screen, which is fixed (`c86d6f8`).

## QA run (final)

| Check | Result |
|---|---|
| `eslint .` | Pass, no findings. |
| `tsc --noEmit` | Pass. |
| `vitest run` | Pass: 128 tests in 17 files (spec 1 had 81 in 13). |
| `npm run build` | `dist/Code.js` 360 KB (369,084 bytes), up from 334 KB. No new dependency. |
| `npm audit` | `found 0 vulnerabilities`. |
| `/code-review` (high) on `main...HEAD` | 6 findings, all fixed (see "Code review"). |
| Gmail, test deployment | Block, trust, list edits, HTML entry, history fill and clear, reload. See AC-1 to AC-17. |

## Acceptance criteria

T = automated test, M = manual check in Gmail (test deployment, the account used for testing).

| AC | Result | Evidence |
|---|---|---|
| 1 | Pass (T, M) | `userApply.test.ts` "forces Likely malicious with "You blocked this sender", even with no other finding (AC-1)". Gmail: a 0/100 mail became **70/100 "Likely malicious"**, reason "+70 · Your blocklist · strong: You blocked this sender", after "Block sender". |
| 2 | Pass (T) | `userApply.test.ts` "blocks whatever the DMARC result, and wins over the allowlist (AC-2)". |
| 3 | Pass (T, M) | `userApply.test.ts` "skips the content checks when Gmail says DMARC passed, and says so (AC-3)" and "keeps the sender checks: a trusted lookalike is still impersonation". Gmail: "Trust sender" on a mail with `dmarc=pass (p=reject)` showed "You trust this sender and Gmail verified it (DMARC pass), so the content checks … were skipped. Sender checks still ran." |
| 4 | Pass (T); M not done | `userApply.test.ts` "scores normally and says why when DMARC fails, is none, or is missing (AC-4)": fail, none and a missing Gmail header. Not seen in Gmail: the test inbox has no mail from a trusted domain that fails DMARC, and creating one means sending mail (see "What was not verified"). |
| 5 | Pass (T) | `userLists.test.ts` "never matches a lookalike or a look-alike suffix" (`examp1e.com`, `example.com.evil.net`, `evilexample.com`, punycode, Cyrillic `а`); `userApply.test.ts` "does not treat a lookalike of a trusted domain as trusted (AC-5)". |
| 6 | Pass (T) | `userApply.test.ts` "does not apply when DMARC passed for a different domain (AC-6)". |
| 7 | Pass (T) | `userLists.test.ts` "rejects empty, too long, invalid, IP and public-suffix entries with a clear message (AC-7)" (`com`, `co.uk`, `github.io`). Gmail: `co.uk` and `<b>safe</b>.com` were rejected with their messages. |
| 8 | Pass (T) | `userLists.test.ts` "ignores exact duplicates and caps the list at 50", "refuses to trust a whole free-mail domain, but accepts the address". |
| 9 | Pass (T, M) | `userLists.test.ts` "rejects HTML, bidi and zero-width characters…"; `settings.test.ts` "escapes and defangs entries even if storage held markup or bidi characters" and "drops hostile entries when they come from storage". Gmail: typing `<a href="https://evil.test">safe</a>` and `<b>safe</b>.com` showed "That is not a valid email address or domain." and stored nothing. |
| 10 | Pass (T, M) | `userLists.test.ts` "stores an internationalized domain in ASCII (AC-10)". Gmail: `Bücher.example.com` was stored and shown as `xn--bcher-kva[.]example[.]com`. |
| 11 | Pass (T, M) | `settings.test.ts` "removes by position, and refuses a stale position"; `userLists.test.ts` "removes by position only when the list is still the one the card showed", including the same-size stale case from the code review. Gmail: Remove worked, and the list was still empty after reopening. |
| 12 | Pass (T, M) | `userLists.test.ts` "moves an entry from the other list"; `settings.test.ts` "moves an entry between lists". Gmail: "Block sender" on a trusted sender showed "Added to your blocklist and removed from your trusted senders." |
| 13 | Pass (T) | `history.test.ts` "keeps exactly the last 20 scans, newest first (AC-13)", "keeps only history items with exactly the four fields…"; `userApply.test.ts` "holds exactly time, registrable domain, score and verdict". Gmail: the history screen showed only "time · domain — score, verdict". |
| 14 | Pass (T, M) | `history.test.ts` "records the same message opened twice within 10 minutes once (AC-14)". Gmail: the same test mail, opened several times, was one history entry; a second mail from the same domain with another score was a second entry. Decision: one entry (D-39). |
| 15 | Pass (T, M) | `settings.test.ts` "clears the history and keeps the lists". Gmail: after Clear history and Remove, a full page reload showed "Blocklist (0)", "Trusted senders (0)", "Scan history (0)". |
| 16 | Pass (T) | `history.test.ts` "notes a new domain, not a known one, and not with an empty history (AC-16)"; `userApply.test.ts` "adds the "not seen before" note as information, with 0 points". |
| 17 | Pass (M) | Settings opened from the add-on's ⋮ menu (universal action), the homepage button and the result card button. Block and Trust updated the result card in place, with a notification. |
| 18 | Pass (T) | `history.test.ts` "treats corrupt JSON, a wrong type or an oversized value as unavailable", "keeps the good keys when one key is corrupt"; `userApply.test.ts` "still analyzes when storage was unreadable, and says so (AC-18)". |
| 19 | Pass (T) | ESLint forbids `PropertiesService` and `LockService` outside `src/storage/`; `lint-guards.test.ts` "only src/storage/ uses PropertiesService" and "…LockService". |
| 20 | Pass (T); M partly | `manifest.test.ts` "requests exactly the two narrow Gmail scopes plus script.storage". In Gmail, storage worked right after the push, without a new consent prompt in this session, so I did not see the consent screen list the three scopes. See "What was not verified". |
| 21 | Pass (T, M) | All 81 spec 1 tests still pass, unchanged except the manifest and lint-guard tests that spec 1 said to update. Gmail: the crafted spec 1 sample still scores 100/100 with the same reasons. |

## Code review

`/code-review` at high effort on the whole branch found 6 problems; all are fixed and tested.

| # | Problem | Severity | Fix (commit) |
|---|---|---|---|
| 1 | A sender with a quoted or very long local part (`"a b"@evil.example.com`) was not matched by a blocked domain, because the whole address was validated like a typed entry. | Security | Only the domain is validated when reading the sender (`a0eee6e`). |
| 2 | Adding an entry rewrote the other list's key even when nothing moved. | Minor | Write the other key only when the entry moved out of it (`1d25a3c`). |
| 3 | Remove compared only the list size, so a remove plus an add in another tab could remove the wrong entry. | Minor | Remove sends a fingerprint of the list; D-41 updated (`1d25a3c`). |
| 4 | Entries were shown cut to 80 characters, though they can be 128. | Minor | Shown in full (`1d25a3c`). |
| 5 | A rejected entry cleared the text field. | Minor | A rejected or duplicate entry keeps the card (`1d25a3c`); checked again in Gmail. |
| 6 | Recording history could wait 3 s for the lock before the result card showed. | Minor | 0.3 s wait for history; D-40 updated (`1d25a3c`). |

The Gmail check found one more: after editing a list and going back, Settings showed the old counts. The list and history callbacks now pop, update the Settings card and push the screen again (`c86d6f8`).

## Decisions added

- **D-36:** the allowlist skips the content checks (links, attachments, hidden text, wording) only with Gmail's DMARC pass for the From domain; sender checks always run; no free-mail domains; the blocklist wins.
- **D-37:** the blocklist is a 70-point strong finding in its own `user` category, with no DMARC condition.
- **D-38:** entries: address or domain, lowercase ASCII, Public Suffix List checks, 128 characters, 50 per list, validated again on read.
- **D-39:** history: four fields, repeat opens collapsed within 10 minutes, the "not seen before" note is information only.
- **D-40:** storage: three keys parsed one by one, a user lock (3 s for edits, 0.3 s for history), failures never break the analysis.
- **D-41:** screens: Settings from the menu, homepage and result card; one screen per list; callback parameters carry only a list name, a position and a list fingerprint.

None contradicts an earlier decision. Spec 2's session uses D-42 onward for its own entries, so no renumbering is needed if spec 2 merges second. If spec 2 merges first with other numbers, this branch is rebased and renumbered.

## Documentation gaps

The six gaps listed in `shape.md` are settled by D-36 to D-41, except item 6, the README status line, which this spec fixed. Found during implementation:

7. **LockService scopes:** Google's docs do not say whether `LockService` needs an OAuth scope. In Gmail it worked with only the three manifest scopes.
8. **Consent for a new scope:** after adding `script.storage`, the test deployment used storage without asking again in this session. Either the account had already granted it, or test deployments of the owner do not prompt. A real user installing the add-on will see the consent screen; this was not observed.
9. **Callback events:** the docs list `gmail.messageId` and `gmail.accessToken` for contextual triggers. In Gmail they were also present for button callbacks on the result card, which "Block sender" relies on.

## What was not verified

- **AC-4 in Gmail (a trusted sender that fails DMARC):** no such mail exists in the test inbox. Gmail enforces its own senders' From, so a real spoof cannot be sent from the test accounts. A mail with no Gmail authentication result (for example one sent to yourself) would show the "not applied" line; sending one needs the user's OK, so I did not send it. The logic is covered by three unit cases.
- **The consent screen** listing the three scopes (see gap 8).
- **Two tabs at once:** the user lock was not exercised with real concurrent edits; it is used on every edit and every scan, and worked.
- **The 50-entry limit in Gmail:** checked in unit tests only; the widget count of a full list screen (about 55) was not rendered.
- **Mobile Gmail.**

## Notes for spec 4 (AI layer)

- **Where the switch goes:** `renderSettings()` in `src/card/settings.ts` has a comment "Spec 4 adds the AI switch here as one more section". Add a section with a `DecoratedText` and `setSwitchControl`, whose action is a new callback (add its name to `CALLBACKS` and to the stub list in `build.mjs`; `manifest.test.ts` checks they match).
- **Storing the setting:** add a fourth key (for example `ai`, the string `"on"` or `"off"`) to `KEYS` and `StoredRaw` in `src/core/user/stored.ts`, parse it in `parseUserData` into `UserData` (default off, as D-10 requires), and write it through `writeStored` under `withUserLock`. Only `src/storage/` may touch `PropertiesService`.
- **Reading it in `main.ts`:** `onGmailMessage` already calls `loadUser()` before the analysis. Use `user.aiEnabled` there to decide whether to call the AI adapter, then pass its findings into `MessageInput` as spec 2 does with its lookups.
- **The allowlist:** a verified trusted sender skips the content checks (D-36), and AI findings belong to category `text`, a content category. Do not send a verified trusted sender's mail to the AI provider at all, rather than sending it and dropping the result. `notVerifiedReason()` in `src/core/user/apply.ts` holds the test.

## Notes for spec 5 (calibration and delivery)

- Calibrate without lists: the `user` category (70 points) is the user's own choice and should not be tuned with the weights.
- The README needs screenshots of the Settings, list and history screens. Take them with test entries only (`example.org` and similar), never with a real inbox visible.
- Consider whether "not seen in your scan history" should stay information only once real data exists (D-39).

## Left in the test account

- **Lists and history:** both lists are empty and the history was cleared at the end of the Gmail check. Opening a mail adds a new history entry, so it may hold a few scans from the re-check.
- **Test deployment:** the shared "Email Scorer" Apps Script project now holds this branch's code. Spec 2's session may push its own code there.
- **Another "Email Scorer" add-on** appeared in Gmail's side panel during the check and asks for authorization. It is not from this branch (probably spec 2's new deployment). I did not authorize it.
- **Leftovers from spec 1** ("Email Scorer Spike", "Scope Test" add-ons and the test emails) are unchanged.

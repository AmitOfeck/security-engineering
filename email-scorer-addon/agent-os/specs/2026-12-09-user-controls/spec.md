# Spec: Add-on spec 3, user controls

## Goal
The user can block or trust a sender, see and edit both lists, and see their last 20 scans. A blocked sender is always "Likely malicious". A trusted sender skips the content checks only when Gmail verified it with DMARC, and the card says when the allowlist was not applied and why. History holds only time, sender domain, score and verdict. Broken or hostile stored data never breaks the analysis card.

## Requirements traced
| ID | Satisfied by | Criteria |
|----|-------------|----------|
| X-4 | Blocklist, allowlist, settings and list screens, card buttons | AC-1 to AC-12, AC-17 |
| X-5 | History, history screen, "not seen before" note | AC-13 to AC-16 |
| R-4 | Fixed reason and info lines for every list effect | AC-1 to AC-4 |
| T-3 | Validation, escaping, DMARC condition, callback checks | AC-3 to AC-10, AC-18, AC-19 |

## Design

### Files
```
src/core/user/lists.ts       normalizeEntry, addEntry, removeAt, matchEntry, senderEntry (pure)
src/core/user/history.ts     parse, recordScan, sameScan, relative time (pure)
src/core/user/stored.ts      parseList / parseHistory: stored JSON -> validated values (pure)
src/core/user/apply.ts       applyUserLists: blocked finding, allowlist, history note (pure)
src/core/view/settingsView.ts  view-models for the settings, list and history screens
src/storage/userStore.ts     the only PropertiesService and LockService code
src/card/settings.ts         settings, list and history cards; ActionResponse builders
src/actions.ts               callback entry points (block, trust, add, remove, clear, open)
```
Shared files get small additive changes: `types.ts` (category `user`, source `user`, new rule and info ids, `MessageInput.user`), `scoring.ts` (the `user` cap), `analyze.ts` (calls `applyUserLists`), `viewModel.ts` (templates), `render.ts` (a "Your lists" section), `main.ts`, `build.mjs` (stubs), `appsscript.json`, lint config.

### Data flow
```
onGmailMessage: read message -> readStored() (adapter; never throws, returns raw strings or "unavailable")
  -> parseUserData() (core) -> analyze({...input, user}) -> render result with Block/Trust buttons
  -> recordScan() (core) -> writeHistory() (adapter, under the user lock; a failure is ignored)
Button callbacks: re-read the sender from the open message, change the list under the lock,
  re-run the analysis (without recording history), updateCard + a fixed notification.
```

### Data model
```ts
type UserData = {
  blocklist: string[];           // normalized entries (D-38)
  allowlist: string[];
  history: Scan[];               // newest first, at most 20
  unavailable: boolean;          // some stored value could not be read
};
type Scan = { t: number; d: string; s: number; v: Verdict };  // ms time, registrable domain or "", score, verdict
```
Storage keys: `blocklist`, `allowlist`, `history`, each a JSON array.

### Rules
- **Entries (D-38):** trimmed, lowercased; a domain is converted to ASCII (punycode). An entry with `@` is an address (dot-atom local part, at most 64 characters, plus a valid domain); otherwise it is a domain. A domain must have a suffix on the Public Suffix List, must not be a suffix itself (`com`, `co.uk`, `github.io`), and must not be an IP. At most 128 characters, 50 per list. Exact duplicates are ignored. A free-mail domain cannot be added to the allowlist. Adding to one list removes the same entry from the other.
- **Match:** an address entry matches the From address exactly (lowercased, domain in ASCII). A domain entry matches the From host or any subdomain of it. A lookalike never matches, because matching is exact string comparison on ASCII.
- **Blocklist (D-37):** a match adds the finding `user.blocked`, 70 points, category `user` (cap 70), source "Your blocklist". It is strong, so the score is at least 70 and the verdict is "Likely malicious". No DMARC condition.
- **Allowlist (D-36):** applies only when not blocked, the entry matches, Gmail's DMARC result is `pass`, and the registrable domain of Gmail's `header.from` equals the registrable domain of the From host. Then findings in `links`, `attachments`, `hidden` and `text` are dropped, and the info line says so. Otherwise all checks count, and the info line says the list was not applied and why (no Gmail result, DMARC result `X`, or DMARC passed for another domain).
- **History (D-39):** after each analysis, add `{t, d, s, v}` at the front; if the newest entry has the same domain, score and verdict and is under 10 minutes old, replace it instead (a repeat open). Keep 20. Button re-renders are not recorded. If the domain is known, the history has entries, and none of them has this domain (a scan of this same domain at the front, under 10 minutes old, is ignored as a repeat open), the card shows "This sender domain is not in your scan history (last 20 scans)", 0 points.
- **Storage failure (D-40):** each key is parsed on its own. Invalid JSON, a non-array or a value over 9 KB makes that key empty and sets `unavailable`; an invalid item inside a valid array is dropped. With `unavailable`, the card shows "Your lists or history could not be read" and the analysis runs as usual.

### Screens (D-41)
- **Result card:** after "Checked and not checked", a "Your lists" section with one button set: "Block sender", "Trust sender", "Settings". Block and Trust appear only when the sender gives a valid entry: the registrable domain, or the full address for free mail.
- **Settings card:** "Blocklist (N)", "Trusted senders (N)" and "Scan history (N)" buttons, each pushing its screen, and a short explanation. Spec 4 adds its toggle as one more section.
- **List screen:** one line per entry with a "Remove" button, a text input, and an "Add" button. The notification says what happened, with fixed text.
- **History screen:** one line per scan: "5 min ago", then the defanged domain, score and verdict; and "Clear history".
- **Callback parameters:** only `list` (`block` or `allow`), `index` and `version` (a fingerprint of the list the card showed). Remove checks that the stored list has the same fingerprint and that `index` is in range; otherwise it re-renders with "The list changed in another tab". A rejected entry only shows its message, so the typed text stays.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| TH-12 spoofed allowlisted sender | Allowlist needs Gmail's DMARC pass for the From domain; sender checks always run | `user/apply.ts` |
| TH-13 lookalike of an allowlisted domain | Exact ASCII match on host or subdomain; the impersonation check still runs | `user/lists.ts` |
| TH-14 markup in entries | Strict syntax on write and on read; every value shown goes through `displayText` and `defang` | `user/lists.ts`, `user/stored.ts`, `view/settingsView.ts` |
| TH-15 corrupt stored data | Per-key parsing with type checks, size limit, unknown fields rejected; storage read and write wrapped so they never throw into the analysis | `user/stored.ts`, `storage/userStore.ts`, `main.ts` |
| TH-16 forged callback parameters | Parameters are `list`, `index`, `version` only, all checked; the sender is re-read from the open message; added text is validated like typed text | `actions.ts`, `user/lists.ts` |
| TH-17 concurrent writes | Read-change-write under `LockService.getUserLock()`; busy lock → "Try again", history write skipped | `storage/userStore.ts` |
| TH-18 content in history or logs | History type has four fields, enforced on write and read; nothing about lists or history is logged | `user/history.ts`, `main.ts` |
| TH-19 trusting a free-mail domain | Free-mail domains rejected for the allowlist; the Trust button adds the full address for free mail | `user/lists.ts` |
| Over-broad storage access | `PropertiesService` and `LockService` allowed only in `src/storage/` (lint rule and test) | `eslint.config.js`, `lint-guards.test.ts` |
| Over-broad scopes | Manifest adds only `script.storage` | `appsscript.json`, `manifest.test.ts` |

## Acceptance criteria
T = test, M = manual check in Gmail.

**Blocklist**
1. (T, M) A blocked domain or address forces "Likely malicious" with the reason "You blocked this sender", even with no other finding.
2. (T) A blocked sender is blocked whatever the DMARC result, and a blocked sender that is also allowlisted is not allowlisted.

**Allowlist**
3. (T, M) An allowlisted domain with DMARC pass skips the content checks, and the card says so. Sender checks still run.
   - *Changed later by D-50:* only the link and wording checks are skipped; attachment and hidden-text findings are kept.
4. (T, M) An allowlisted domain with DMARC fail, none, or no Gmail result is scored normally, and the card says the allowlist was not applied and why.
5. (T) A lookalike or a look-alike suffix (`examp1e.com`, `example.com.evil.net`, `evilexample.com`) of an allowlisted domain is not allowlisted.
6. (T) DMARC pass for a different domain than the From domain does not apply the allowlist.

**Entries**
7. (T) Invalid entries are rejected with a clear message: empty, too long, not an address or domain, an IP, or a public suffix (`com`, `co.uk`, `github.io`).
8. (T) Duplicates are ignored, the list is capped at 50, and a free-mail domain cannot be trusted.
9. (T, M) An entry holding HTML or bidi characters renders as text, both when typed (rejected, message fixed) and when read from storage (escaped).
10. (T) An internationalized domain is stored in ASCII (punycode) and matches the sender.
11. (T, M) Removing entries works, and a stale remove (the list changed) removes nothing.
12. (T) Adding an entry to one list removes it from the other.

**History**
13. (T) History keeps exactly the last 20 scans, each with only `t`, `d`, `s` and `v`.
14. (T) Opening the same message twice within 10 minutes gives one entry.
15. (T, M) Clearing history and removing entries survive a reload.
16. (T) The "not seen before" note shows for a new domain, not for a known one, and not when the history is empty.

**Robustness and platform**
17. (M) Settings opens from the add-on menu and the homepage; Block and Trust on the result card update the card.
18. (T) Corrupt JSON, a wrong type, an oversized value or unknown fields in storage do not break the analysis card; the card says the lists could not be read.
19. (T) Only `src/storage/` uses `PropertiesService` or `LockService`.
20. (T, M) The manifest lists exactly the three scopes for this stage, and the consent screen shows them.
21. (T) Everything from spec 1 still passes.

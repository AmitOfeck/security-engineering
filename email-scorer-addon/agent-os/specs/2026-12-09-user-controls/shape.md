# Shape: Add-on spec 3, user controls

## Summary
Give the user four controls, all stored per user in `UserProperties` (D-15):
- a **blocklist** of addresses or domains, which forces "Likely malicious";
- an **allowlist**, which skips the content checks, but only when Gmail says DMARC passed for the sender (D-5);
- a **scan history** of the last 20 scans, holding only time, sender domain, score and verdict;
- the **screens** to view and change them, plus "Block sender" and "Trust sender" buttons on the result card.

Nothing new leaves Google. The core stays pure: `main.ts` reads storage before `analyze()` and passes the lists in, and a new adapter, `src/storage/`, is the only code that touches `PropertiesService`.

## Requirements covered
| ID | How |
|----|-----|
| X-4 | Personal blocklist and allowlist, with a settings screen. |
| X-5 | Scan history screen, and a "not seen before in your scan history" note on the result card. |
| R-4 | The card says when a list changed the result, and why the allowlist was not applied. |
| T-3 | Every stored value and every callback parameter is validated; the allowlist cannot silence spoofing. |

Decisions served: D-15 (what to build), D-5 (allowlist only with DMARC pass, no negative points), D-16 (`script.storage`), and the card rules of D-6 and D-28.

## Not in scope
- The AI on/off switch. Spec 4 adds it to the settings screen built here. The settings card is a list of sections, so one more section is one more function call.
- Network calls, weight calibration, sharing lists between users, import or export.
- Using the allowlist to add new brands or own domains to the lookalike check (D-21 mentions this as a later idea).

## Research (primary sources, checked 2026-12-09)
- **PropertiesService limits:** 9 KB per value and 500 KB per property store; 50,000 reads or writes per day for consumer accounts and 500,000 for Workspace; exceeding a limit throws ([quotas](https://developers.google.com/apps-script/guides/services/quotas), [Properties guide](https://developers.google.com/apps-script/guides/properties)). Our caps keep every value far below 9 KB (D-38).
- **Concurrency:** `LockService.getUserLock()` stops the same user from running a code section twice at once; `tryLock(ms)` returns false instead of throwing ([Lock Service](https://developers.google.com/apps-script/reference/lock/lock-service), [Lock](https://developers.google.com/apps-script/reference/lock/lock)). Two Gmail tabs are two executions of the same user, so a user lock is the right one. The docs do not say whether LockService needs an OAuth scope; the Gmail test confirms it needs none (see the report).
- **Card navigation:** `Navigation.pushCard`, `popCard` and `updateCard`; Google recommends `updateCard` when an action changes the current card and `pushCard` for a new screen ([card navigation](https://developers.google.com/workspace/add-ons/how-tos/navigation)). Callbacks return an `ActionResponse` with a navigation and an optional notification.
- **Universal actions:** a manifest entry with `runFunction` shows a menu item in every context; the callback returns a `UniversalActionResponse` that displays cards ([universal actions](https://developers.google.com/workspace/add-ons/how-tos/universal-actions)). We use it for "Settings", and the homepage gets a button to the same screen.
- **Callback inputs:** an action's parameters and the form inputs arrive in the event object (`commonEventObject.parameters`, `commonEventObject.formInputs`), and in Gmail the event also carries `gmail.messageId` and `gmail.accessToken` ([event objects](https://developers.google.com/workspace/add-ons/concepts/event-objects)). Both are under the control of whoever can send a request to the add-on, so they are validated like any input.
- **Widget limit:** 100 per card ([card v1 reference](https://developers.google.com/workspace/add-ons/reference/rpc/google.apps.card.v1)). Each list therefore gets its own screen of at most 50 entries (D-41).
- **Input validation:** spec 1's helpers already give us `toASCII` (punycode) and `tldts` with private suffixes, which tell a registrable domain from a public suffix (`co.uk`, `github.io`). No new dependency is needed.
- **Where a source disagrees:** none of these sources disagrees with a decision. Spec 1 noted that one Google page says 100 widgets per section and another per card; we keep budgeting per card.

## Threats specific to this spec
| # | Threat | Effect |
|---|---|---|
| TH-12 | Attacker spoofs an allowlisted sender | Content checks are skipped for a phishing mail. |
| TH-13 | Attacker registers a lookalike of an allowlisted domain | Same, without spoofing. |
| TH-14 | A list entry or stored value holds HTML, bidi or control characters | Fake text or a link inside the settings or result card. |
| TH-15 | Corrupt, oversized or hand-edited stored JSON | The analysis crashes, or garbage reaches the card. |
| TH-16 | Forged or stale callback parameters | Wrong entry removed, or an attacker-chosen value written to a list. |
| TH-17 | Storage writes from two tabs at once | A list edit is silently lost. |
| TH-18 | History or logs keep message content | Privacy leak beyond D-15. |
| TH-19 | Allowlisting a whole free-mail domain | Every `gmail.com` sender passes DMARC, so the allowlist would trust anyone. |

Mitigations are in `spec.md`, section Security.

## Decisions made
The user authorized the agent to take its own recommendation on each choice and to stop only if a choice contradicts or weakens an earlier decision. None does: D-36 keeps D-5's DMARC condition and adds to it; D-41 keeps D-28's rule that nothing from the email goes into an action.

| D | Choice |
|---|---|
| D-36 | Allowlist: which checks are "content checks", the exact DMARC test, no free-mail domains, blocklist wins |
| D-37 | Blocklist: a 70-point strong finding in its own category; applies without DMARC |
| D-38 | List entries: address or domain, normalized, validated on write and on read, 128 characters, 50 per list |
| D-39 | Scan history: four fields, repeat opens collapsed, the "not seen before" note is information only |
| D-40 | Storage: three keys, parsed one by one, a user lock for writes, failures never break the analysis |
| D-41 | Screens: Settings through a universal action and the homepage, one screen per list, buttons on the result card, callback parameters carry no list values |

## Documentation gaps found
1. D-15 says the allowlist skips "the content checks" but does not say which checks those are. D-36 settles it.
2. D-15 and D-3 call the "not seen before" note "weak"; it is not clear whether that means a weak finding (points) or a note. D-39 settles it as a note.
3. D-15 does not say whether the blocklist needs DMARC, nor what score a blocked sender gets. D-37 settles both.
4. D-15 does not say whether the "sender domain" in history is the full host or the registrable domain. D-39 uses the registrable domain.
5. D-28 says nothing from the email goes into an action. The "Remove" button needs to say which entry to remove, and an entry can come from an email's sender. D-41 uses the entry's position instead, so the rule holds as written.
6. The README's status line says "URLhaus reputation (spec 3)" and "user settings (spec 4)", but the roadmap puts URLhaus in spec 2 and user controls in spec 3.

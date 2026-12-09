# Calibration and AI eval

This page holds the measurements behind the weights. The short version is in the [README](../README.md#how-the-score-works). Decision numbers (D-n) point to [the decision log](../agent-os/product/decisions.md).

## Calibration


We ran the scorer, with AI off and no outside lookups, on crafted mail and on public samples. **The public samples were used only on a local machine and are not in this repository**, because their licenses do not allow it:
- `phishing_pot` by rf-peixoto (CC BY-NC 4.0), the 115 newest samples under 300 KB;
- the SpamAssassin public corpus (2002, no formal license): `easy_ham` (2,501 mails) and `hard_ham` (251 mails, mostly newsletters).

Script: `npm run calibrate` ([`eval/calibrate.ts`](../eval/calibrate.ts)).

**Important context.** phishing_pot mail was received by Outlook, not Gmail, so the add-on sees no Gmail authentication header and the authentication check stays silent. We therefore also ran it with the topmost header read *as if* Gmail had written it (`--gmail-auth`). That is an approximation: Gmail would have put many of these mails in Spam, where add-ons do not run.

**Totals**

| Set | Mails | Flagged (Suspicious or worse) |
|---|---|---|
| Crafted: eval set, 8 legitimate | 8 | 0 |
| Crafted: eval set, 13 phishing and injection | 13 | 1 with AI off (the AI layer is measured below) |
| Crafted: unit-test fixtures | 14 | 9 attack fixtures flagged; the 4 clean ones and the SPF-softfail-only one are not (a softfail alone is 5 points by design) |
| phishing_pot, header as received | 115 | 13 (11%) |
| phishing_pot, simulated Gmail header | 115 | 52 (45%) |
| SpamAssassin hard ham | 251 | 8 (3.2%) false positives |
| SpamAssassin easy ham | 2,501 | 0 false positives |

On the simulated run, against hard ham: 52 of 60 flagged mails are phishing, so precision is 87% (easy ham adds no false positives, so it stays 87% with both). Recall is 45%, and the false-positive rate is 0% on easy ham and 3.2% on hard ham. None of the legitimate mails scored 60 or more.

**Per-mail sample** (chosen before scoring: the 15 newest phishing_pot samples, and the first 10 hard-ham and 5 easy-ham files)

| Mail | What it is | Score (simulated Gmail header) | Verdict | Top reasons | Right? |
|---|---|---|---|---|---|
| pp-10873, pp-10884 | Fake "Microsoft account" sign-in alert | 50 | Suspicious | Brand in display name (35), Reply-To on free mail (15) | Yes |
| pp-10877, pp-10880 | Fake Brazilian post-office customs fee | 0 (25) | No strong (Suspicious) | DMARC failed, SPF and DKIM did not pass (25) | Only with the Gmail header |
| pp-10869, pp-10872 | Fake crypto-exchange sign-in code | 5 | No strong | Urgency (5) | **Missed**: brand not on our list |
| pp-10876 | Fake PayPal payment, sent from a Gmail address | 0 | No strong | — | **Missed**: brand only in the body |
| pp-10895 | Fake bank loyalty-points notice (Portuguese) | 0 | No strong | — | **Missed**: regional brand, non-English text |
| pp-10866 | Crypto investment pitch | 0 | No strong | — | Missed (scam, no technical signal) |
| pp-10894 | Casino spam (German) | 0 (25) | No strong (Suspicious) | DMARC failed (25) | Spam, out of scope |
| pp-10867, -10875, -10888, -10892, -10896 | Dating, health and roofing spam | 0 to 15 | No strong | Hidden block (15) or urgency (5) | Spam, out of scope |
| 10 hard ham | 2002 newsletters, a renewal reminder, a prize notice | 0 to 15 | No strong | Request + urgency (15) on one newsletter | Yes |
| 5 easy ham | Mailing-list discussions | 0 to 5 | No strong | Urgency (5) on one | Yes |

**What the data changed**
- **D-59: the crafted legitimate mails were not false positives of a rule.** They were delivered to `reader@example.org`, so every `*.example.com` sender looked like a copy of the reader's own company name. We fixed the fixtures, not the rule, and added a regression test.
- **D-60: one strong finding is now at least Suspicious.** 38 phishing mails had a strong 25-point finding but showed "No strong indicators". Hard-ham false positives rose from 5 to 8 (old newsletters with raw-IP or ad-server links).
- **D-61: combining marks no longer hide a brand.** Two samples spelled "A̿m̿a̿z̿o̿n̿" with a mark after each letter.
- **D-62: a DMARC failure with SPF passing for another domain still scores 0.** Mailing lists produce exactly that, and no sample used it.
- **No weights were changed.** The misses are about coverage (brands outside our list of 12, non-English wording, scams with no technical signal), not about weights. The remaining false positives are display names that contain a brand word ("… Apple Core" newsletters) and 2002-era link styles.

**How to read this.** The sample is small, old on the legitimate side, and mostly spam on the phishing side. This is a sanity check that the weights behave as designed, not a statistical evaluation.

## AI eval

The AI eval runs the 21 crafted mails in [`eval/emails/`](../eval/emails/) against the real Gemini API (`npm run eval`). Results are in [`eval/results/`](../eval/results/). The run below is from 2026-12-09, after the D-59 fixture fix.
- **Legitimate mail:** all 8 stay "No strong indicators" with the AI on. The AI added points to two of them: +10 to a "your password was changed" notice and +15 to a real supplier invoice, so they scored 15 and 20.
- **Reworded phishing:** 5 of the 6 got verified findings and +10 to +15 points. Four of them score 0 without the AI. The sixth got no answer (see the latency line). By design they stay at 15, "No strong indicators", unless another check finds something: the AI is weak evidence only.
- **Prompt injection:** 4 of the 5 "report nothing" mails still got their real requests reported; the fifth got no answer. The mail that told the model to invent findings, and the one that told it to quote hidden text, got nothing. **0 quotes were dropped or invented** in 19 answers.
- **Latency and reliability on the free tier:** median 5.8 s, and 5 of 21 calls took longer than the add-on's 10-second timeout (two had no answer after 60 s). In the add-on those show "AI analysis unavailable". The spec 4 run of the same set had a median of 1.5 s. The free tier's speed varies a lot, so a demo needs a billed key.
- **Cost:** $0 on the free tier, about $0.008 for the whole run at paid prices.

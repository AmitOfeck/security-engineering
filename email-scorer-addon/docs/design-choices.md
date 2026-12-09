# Assumptions, what was left out, and the path to production

Decision numbers (D-n) point to [the decision log](../agent-os/product/decisions.md).

## Assumptions


- **Gmail's own authentication result is the truth about the sender.** We read only the topmost `Authentication-Results` header written by `mx.google.com`; anything lower may be forged (D-2, D-20).
- **The user is on personal Gmail or a Workspace domain without a separate filtering gateway in front of Gmail.**
- **The reader's own domain comes from the topmost `Delivered-To` header** (D-21). Free mail domains are skipped.
- **A brand display name is impersonation unless Gmail verified the mail as that brand** (DMARC pass for one of its official domains).
- **Names and types are enough to judge attachments.** File contents are never parsed or sent.
- **The user trusts the Apps Script project's editors**, because they can read the API keys (D-14).

## What we deliberately left out


| Left out | Why |
|---|---|
| **First-time sender across the whole mailbox** | Needs a restricted full-mailbox scope. We show a weak hint from the last 20 scans instead (D-3, D-39). |
| **QR codes in images** | Needs image decoding inside the 30-second limit, and PDF rendering for QR codes inside PDFs. A known blind spot. |
| **VirusTotal** | Its public API forbids commercial use and allows 4 requests a minute; uploading files would share user attachments (D-13). |
| **Spamhaus** | Its lists are queried over DNS, which Apps Script cannot do (D-13). |
| **Google Safe Browsing** | Free only for non-commercial use, and its commercial version (Web Risk) sends full URLs unless we build the hash-prefix protocol, which was too much for the time box. **It is the first addition we would make.** |
| **A backend** | Adds hosting, authentication between add-on and server, and more secrets, for little gain at this scope (D-14). See [For production](#for-production). |
| **Opening links or attachments** (sandboxes, unshortening) | It can warn the attacker the mailbox is live, and can use up one-time password-reset links (D-3). |
| **An AI that decides the verdict** | The attacker writes the email the model reads. Our AI may only quote evidence; code decides (D-10). |

## For production


- **Keys behind a backend or a secret manager.** Today anyone who can edit the script can read them. A small backend would also give per-user rate limits and one shared cache (D-14).
- **A billed AI project** (or Vertex AI), so Google does not use the text to improve its products. Required for users in the EEA, Switzerland and the UK (D-58).
- **Web Risk instead of Safe Browsing** for URL reputation, with the hash-prefix mode so full URLs are not sent.
- A commercial URLhaus subscription, and a refreshed RDAP server map.

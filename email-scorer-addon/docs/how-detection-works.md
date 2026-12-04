# How detection works

A plain-language guide to each check the add-on runs: what it looks at, where that data sits in an email, how the check works physically, and how you can see it yourself in Gmail.

No security background is assumed. For *why* we chose these checks and the sources behind them, see `../agent-os/product/research/signals.md`. For the decisions and exact weights, see `../agent-os/product/decisions.md` (D-1 to D-8).

The code snippets below illustrate the idea. They are not the final implementation.

## The core idea

An email is like a letter: anyone can write anything on the envelope, including "From: PayPal". Nothing in the email protocol stops it. So everything inside an email is controlled by whoever sent it, and if the sender is an attacker, they will make it look right.

We therefore look for two kinds of evidence:
- **Things the attacker does not write.** The main example: when a mail arrives, Gmail checks whether it really came from the domain it claims, and writes down the result.
- **Contradictions.** The attacker controls each field separately, but when they lie, the fields stop agreeing. The name says PayPal and the address does not. The link text shows one address and goes to another.

Everything below is built on those two ideas.

## The running example

These are the headers (technical lines at the top of a mail) of a spoofed message. The checks below refer back to it.

```
Received: from mail.evil.example (203.0.113.5)
        by mx.google.com
Authentication-Results: mx.google.com;
       spf=fail smtp.mailfrom=evil.example;
       dkim=none;
       dmarc=fail (p=REJECT) header.from=paypal.com
From: "PayPal Support" <service@paypal.com>
Reply-To: billing.team@gmail.com
Subject: Your account will be suspended in 24 hours
```

---

## 1. Sender authentication

### The problem
Anyone can put any address in the "From" line. Three checks were invented to fix that. All three rely on **DNS**, the internet's phone book. Only the owner of a domain can write records into its DNS, and that is what makes these checks trustworthy.

### Check one: the list of allowed servers (SPF)
PayPal publishes a list in its DNS: "these are the servers allowed to send mail for me." When a mail arrives, Gmail sees which IP address it came from and checks whether that address is on the list.

The IP address cannot be faked, because it is the actual network connection. If the server is not on the list, the check fails.

Think of it as the guest list at the door of an event.

See PayPal's list yourself:
```bash
dig +short TXT paypal.com | grep spf
```

### Check two: the digital signature (DKIM)
PayPal has a secret key. Its mail server signs every outgoing mail with it, and the signature goes into a header of the mail. PayPal publishes the matching public key in its DNS.

Gmail fetches the public key and verifies the signature. If it is valid, the mail really left PayPal and nobody changed it on the way. An attacker cannot produce this signature without the secret key.

Think of it as a wax seal on a letter.

### Check three: the policy and the match (DMARC)
The first two checks have a gap: they check a technical domain the user never sees, not necessarily the one in the "From" line. An attacker can send from their own server, pass SPF for their own domain, and still write "PayPal" in the "From" line.

DMARC closes that gap. It requires that the domain which passed SPF or DKIM is the same domain shown in "From".

The domain owner also publishes what to do with mail that fails:
```
p=none        just report it, deliver anyway
p=quarantine  send it to spam
p=reject      do not deliver it
```

See PayPal's policy:
```bash
dig +short TXT _dmarc.paypal.com
```

### What Gmail does with this
When a mail reaches Gmail, Gmail runs all three checks itself and writes the results into a header it adds at the top of the mail.

A real PayPal mail:
```
Authentication-Results: mx.google.com;
       dkim=pass header.i=@paypal.com;
       spf=pass smtp.mailfrom=service@paypal.com;
       dmarc=pass (p=REJECT) header.from=paypal.com
```

A spoofed one:
```
Authentication-Results: mx.google.com;
       dkim=none;
       spf=fail smtp.mailfrom=evil.example;
       dmarc=fail (p=REJECT) header.from=paypal.com
```

### Try it in Gmail
1. Open any email.
2. Click the three dots next to the Reply button.
3. Choose **Show original**.
4. At the top is a small table with SPF, DKIM and DMARC, each marked PASS or FAIL. Below it is the raw mail, including the `Authentication-Results` header.

### What our code does
We do not run the three checks ourselves. Gmail already did, and better. We only read the result it wrote.

1. Read the raw mail.
2. Find the **topmost** `Authentication-Results` header written by `mx.google.com`. Only that one: an attacker can put a fake header of their own inside the mail, and it will sit below Gmail's (decision D-2).
3. Extract the three results and the policy.

```javascript
const raw = msg.getRawContent();
const header = findTopGoogleAuthHeader(raw);

const dmarc  = /dmarc=(\w+)/.exec(header)?.[1];   // "fail"
const policy = /p=(\w+)/.exec(header)?.[1];       // "REJECT"
const spf    = /spf=(\w+)/.exec(header)?.[1];     // "fail"
const dkim   = /dkim=(\w+)/.exec(header)?.[1];    // "none"
```

4. Turn them into points (decision D-8):
```
dmarc=fail + p=REJECT or QUARANTINE      -> 40
dmarc=fail + p=NONE, SPF and DKIM fail    -> 20
only spf=softfail                         ->  5
everything passes                         ->  0, shown as information
no Gmail header at all                    ->  0, shown as "could not verify sender"
```

### Why a failure is not always proof
When someone forwards a mail, or a mail goes through a mailing list, the server sending it onward is not the original one. SPF fails, and sometimes the DKIM signature breaks too. The mail is legitimate, but authentication fails.

That is why a failure under a `reject` policy weighs a lot (the owner said explicitly this should never happen), while a soft failure weighs little.

### Why a pass is not proof either
An attacker can buy a domain like `paypa1-secure.com` and set up all three checks correctly. Everything passes, because they really own that domain. The next check catches this.

---

## 2. Sender impersonation

### Where it is
The "From" line has two parts: a display name, and the real address.
```
From: "PayPal Support" <service@paypa1-secure.com>
       ^ display name      ^ real address
```

### How we check it
We keep a short list of well-known brands, plus the user's own domain.

- **Brand name with an unrelated address:** the display name contains a brand from the list, but the address domain is not that brand's.
- **Lookalike domain:** we replace characters that look alike with their base character, then compare to the list.
  ```
  paypa1      -> paypal      (1 looks like l)
  rnicrosoft  -> microsoft   (rn looks like m)
  ```
- **Domain in a foreign script:** a domain with non-Latin characters is written technically with the prefix `xn--` (called punycode). A Cyrillic "а" looks identical to a Latin "a" on screen, but not in this form.

### Try it in Gmail
Click the sender's name at the top of the mail. Gmail shows the full address, not only the name.

---

## 3. Reply-To mismatch

### Where it is
A separate header. In Gmail you see it when you click Reply: it is what appears in the "To" field.
```
From:     ceo@company.com
Reply-To: ceo.company@gmail.com
```
The user clicks Reply, and the answer goes to the attacker instead of the sender. This is common in payment-diversion fraud.

### How we check it
Compare the Reply-To domain with the From domain.
```
same or related domain                     ->  0
free mail provider, sender is a company    -> 15
lookalike of the sender's domain           -> 30
```
On its own this is noisy: newsletters and support systems set a different Reply-To all the time. That is why the related case scores zero.

---

## 4. Deceptive links

### Where it is
In the body of the mail, which is HTML. Every link has two parts: the real target, and the text the user sees.
```html
<a href="http://203.0.113.5/login">https://www.paypal.com</a>
       ^ the real target          ^ what the user sees
```

### Try it in Gmail
Hover the mouse over a link without clicking. The real address appears in the bottom corner of the window. If it differs from the text, the link is deceptive. You can also see the raw HTML under **Show original**.

### How we check it
We read the HTML and find every link.

```javascript
const html = msg.getBody();
```

For each link:
- **The text looks like an address, and its domain differs from the target's.** We compare the main domain only, so this is not flagged:
  ```
  www.paypal.com  vs  paypal.com  ->  same, OK
  ```
- **The target is a raw IP address instead of a name.**
  ```
  http://203.0.113.5/login  ->  flagged
  ```
- **The target host is in punycode.**
  ```
  http://xn--pypal-4ve.com  ->  flagged
  ```

### Traps we handle
- **Marketing mail** routes every link through a click-tracking service, so the text says "Click here" and the target is the mailing service. We compare only when the text itself looks like an address; "Click here" is not checked.
- **No real HTML parser.** Apps Script has no browser, and its XML parser fails on the broken HTML that mails are full of. We use careful regular expressions instead.
- **Encoded characters.** An attacker can write the link text with HTML character codes instead of plain letters. We decode them before comparing.
- **Links that are not web pages** (mail links, links inside the message) are skipped.

**The most important rule: we only read the HTML. We never open the link.** Opening it could tell the attacker the mailbox is live, or use up a one-time link such as a password reset.

---

## 5. Risky attachments

### Where it is
At the bottom of the mail. Every file has a name and a content type.

### How we check it
We look at the name and type only:
```javascript
msg.getAttachments().forEach(a => {
  a.getName();          // "invoice.pdf.html"
  a.getContentType();   // "text/html"
});
```
```
two extensions, the last one risky (invoice.pdf.html)   -> 35
HTML or SVG file                                        -> 30
Office file with macros, or a disk image                -> 20
```
An HTML or SVG attachment is a web page. Opened in a browser, it can show a fake login form.

Gmail already blocks executables and scripts, so we do not check for those. We never open the file or read its content.

---

## 6. Urgent language and sensitive requests

### Where it is
The subject and the text of the mail.

### How we check it
A short list of phrases, searched in the text:
```
"verify your password", "account suspended",
"within 24 hours", "urgent", "wire transfer"
```
```
asks for a password or a payment   -> 10
time pressure                      ->  5
```
This is the simplest check and the weakest: the attacker only has to phrase it differently, and real invoices use the same words. It is capped at 15 points and can never reach "Suspicious" on its own.

---

## How the checks become a verdict

In short (full detail in decisions D-4 to D-8):
- Each check adds points. Each category has a cap, so ten bad links do not count ten times. Checks that pass add nothing; we never subtract.
- The total, capped at 100, maps to a verdict:
  ```
   0 - 29   No strong indicators
  30 - 69   Suspicious
  70 - 100  Likely malicious
  ```
- Two strong findings (25 points or more each) from different categories make the verdict "Likely malicious" regardless of the total.
- Weak checks alone (Reply-To and text only) can never go above "Suspicious".
- The card shows the score, the verdict, and every reason, sorted by points.

### The running example, scored
```
DMARC fail under p=REJECT               40
Reply-To on free mail, From a company   15
Urgent language                          5
                                       ----
Total                                   60   -> Suspicious
```
If the same mail also had a link whose text shows `paypal.com` but goes to an IP address (25 points, strong), there would be two strong findings from different categories, and the verdict becomes "Likely malicious".

## What these checks cannot see
- A QR code inside an image.
- A link inside an attachment.
- A phishing page hosted on a legitimate service such as Google Docs.
- A mail sent from a real account that was hacked: authentication passes and there is no impersonation.

This is why the best verdict says "No strong indicators" and never "Safe".

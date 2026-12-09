# Glossary

Security terms used in the README and the other docs, in plain language.


- **SPF:** the domain's published list of servers allowed to send its mail.
- **DKIM:** a digital signature on the mail that proves a domain signed it and it was not changed.
- **DMARC:** the domain's policy that ties SPF or DKIM to the domain shown in From, and says what to do on failure (`none`, `quarantine`, `reject`).
- **Alignment:** SPF or DKIM passed *for the same domain* as the From address, not for some other domain.
- **Authentication-Results:** the header where the receiving server (here Gmail, `mx.google.com`) writes its SPF, DKIM and DMARC results.
- **Registrable domain:** the part of a name someone can register, such as `paypal.co.uk` in `www.paypal.co.uk`.
- **Lookalike domain:** a domain made to look like another (`paypa1.com`, or `pаypal.com` with a Cyrillic "а").
- **Punycode:** how non-Latin domain names are written in ASCII (`xn--…`); often used for lookalikes.
- **RDAP:** the modern, JSON version of WHOIS: who registered a domain, and when.
- **URLhaus:** abuse.ch's public list of sites that distribute malware.
- **Defanged:** written so it cannot be clicked (`paypal[.]com`, `hxxp://`).
- **Prompt injection:** text in the email that tries to give the AI instructions.
- **Click-tracker:** a newsletter service's redirect link that counts clicks before sending you to the real page.

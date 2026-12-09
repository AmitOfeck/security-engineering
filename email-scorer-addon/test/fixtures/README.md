# Test fixtures

Every `.eml` file here is **crafted by hand** for one test case (D-29). None is real mail.

- Names are reserved (`example.com`, `*.test`, RFC 5737 IPs such as `203.0.113.5`) or the brand domain under test.
- Each file starts with an `X-Fixture-Note:` header that says what it tests.
- Public phishing corpora (`phishing_pot`, CC BY-NC 4.0; Nazario; SpamAssassin) are used locally only, in spec 5, and are never committed.

## `lookup/`

Crafted RDAP and URLhaus answers for spec 2 (D-46). They copy the shape of real answers measured on 2026-12-09 (RFC 9083 events, URLhaus `query_status`), with reserved names only. None was saved from a real lookup.

- `rdap-new.json`, `rdap-old.json`: a registration 5 days and 29 years before the test clock (2026-12-09T12:00:00Z).
- `rdap-no-registration.json`: no `registration` event, as the `.au` registry answered for a real domain.
- `rdap-bad-date.json`, `rdap-future-date.json`, `rdap-pre-1985.json`: dates that must be rejected.
- `urlhaus-*.json`: each `query_status` the API documents, plus the answer to an unknown key. `urlhaus-listed.json` carries markup in a URL, which must never reach the card.

# Test fixtures

Every `.eml` file here is **crafted by hand** for one test case (D-29). None is real mail.

- Names are reserved (`example.com`, `*.test`, RFC 5737 IPs such as `203.0.113.5`) or the brand domain under test.
- Each file starts with an `X-Fixture-Note:` header that says what it tests.
- Public phishing corpora (`phishing_pot`, CC BY-NC 4.0; Nazario; SpamAssassin) are used locally only, in spec 5, and are never committed.

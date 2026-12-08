import { describe, expect, it } from 'vitest';
import { parseAddress, parseAddressList } from '../src/core/parse/address';
import { cutHeaderBlock, parseHeaders, topmost } from '../src/core/parse/headers';
import { normalizeColor, parseHtml } from '../src/core/parse/html';
import { hostInfo } from '../src/core/domain';
import { loadEml } from './eml';

describe('headers (AC-1)', () => {
  it('cuts at the first blank line, CRLF or LF, before the body', () => {
    expect(cutHeaderBlock('A: 1\r\nB: 2\r\n\r\nbody\r\n\r\nmore')).toBe('A: 1\r\nB: 2');
    expect(cutHeaderBlock('A: 1\nB: 2\n\nbody')).toBe('A: 1\nB: 2');
    expect(cutHeaderBlock('A: 1')).toBe('A: 1');
  });

  it('unfolds continuation lines and keeps every copy in order', () => {
    const headers = parseHeaders('X-A: one\r\n  two\r\nX-A: three\r\nX-B:\tfour');
    expect(headers).toEqual([
      { name: 'X-A', value: 'one two' },
      { name: 'X-A', value: 'three' },
      { name: 'X-B', value: 'four' },
    ]);
    expect(topmost(headers, 'x-a')?.value).toBe('one two');
  });

  it('cuts a 25 MB message quickly', () => {
    const raw = 'A: 1\r\n\r\n' + 'QUJD'.repeat(6_250_000);
    const start = performance.now();
    expect(cutHeaderBlock(raw)).toBe('A: 1');
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe('addresses', () => {
  it('takes the real address from the last angle brackets', () => {
    expect(parseAddress('"service@paypal.com" <x@Evil.Test>')).toEqual({
      name: 'service@paypal.com',
      address: 'x@Evil.Test',
      domain: 'evil.test',
    });
    expect(parseAddress('PayPal <a@paypal.com>')?.name).toBe('PayPal');
    expect(parseAddress('plain@example.com')?.domain).toBe('example.com');
    expect(parseAddress('no address')).toBeNull();
  });

  it('splits lists without breaking quoted commas', () => {
    expect(parseAddressList('"Doe, J" <j@a.test>, k@b.test').map((a) => a.domain)).toEqual(['a.test', 'b.test']);
  });
});

describe('domains', () => {
  it('uses private suffixes and multi-part suffixes', () => {
    expect(hostInfo('evil.github.io')?.domain).toBe('evil.github.io');
    expect(hostInfo('https://www.paypal.co.uk/x')?.domain).toBe('paypal.co.uk');
    expect(hostInfo('http://paypal.com@evil.test/x')?.host).toBe('evil.test');
  });

  it('detects IP hosts in dotted, hex and IPv6 form', () => {
    expect(hostInfo('http://203.0.113.5/login')?.isIp).toBe(true);
    expect(hostInfo('http://0x7f.1/')?.isIp).toBe(true);
    expect(hostInfo('http://[2001:db8::1]/x')?.isIp).toBe(true);
  });

  it('detects punycode and Unicode hosts and decodes the label', () => {
    const cyr = hostInfo('https://p\u0430ypal.com/');
    expect(cyr?.isPunycode).toBe(true);
    expect(cyr?.host.startsWith('xn--')).toBe(true);
    expect(cyr?.label).toBe('p\u0430ypal');
    expect(hostInfo('xn--pypal-4ve.com')?.isPunycode).toBe(true);
    expect(hostInfo('example.com')?.isPunycode).toBe(false);
  });

  it('knows whether a suffix is real', () => {
    expect(hostInfo('paypal.com')?.knownSuffix).toBe(true);
    expect(hostInfo('invoice.pdf')?.knownSuffix).toBe(false);
  });
});

describe('html (AC-2)', () => {
  it('extracts links from unquoted, entity-encoded and nested markup', () => {
    const { links } = parseHtml('<A HREF=http://203.0.113.5/x>https://&#x70;aypal.com<b>/acct</b></A><a href="https://a.test">Click <i>here</i></a>');
    expect(links).toEqual([
      { href: 'http://203.0.113.5/x', text: 'https://paypal.com/acct' },
      { href: 'https://a.test', text: 'Click here' },
    ]);
  });

  it('separates visible text, a leading preheader and later hidden text', () => {
    const parsed = parseHtml(
      '<div style="display:none">Preview text</div><p>Hello</p><span style="font-size:0;color:#ffffff">secret</span><style>p{}</style>',
    );
    expect(parsed.visibleText).toContain('Hello');
    expect(parsed.visibleText).not.toContain('secret');
    expect(parsed.visibleText).not.toContain('p{}');
    expect(parsed.hiddenBeforeVisible).toBe('Preview text');
    expect(parsed.hiddenAfterVisible).toBe('secret');
  });

  it('treats text colored like its background as hidden, inherited from ancestors', () => {
    const parsed = parseHtml('<p>Hi</p><table bgcolor="#000"><tr><td><font color="black">dark on dark</font></td></tr></table><p style="color:#fff">white on default</p>');
    expect(parsed.hiddenAfterVisible).toContain('dark on dark');
    expect(parsed.hiddenAfterVisible).toContain('white on default');
  });

  it('does not treat white text on an image or gradient background as hidden (D-35)', () => {
    const parsed = parseHtml(
      '<p>Hi</p><a style="background:linear-gradient(#06c,#04a);color:#fff">Confirm gradient</a>' +
        '<td style="background-image:url(x.png)"><span style="color:#fff">On image</span></td>' +
        '<div style="background:#000"><span style="background:transparent;color:#000">Still hidden</span></div>',
    );
    expect(parsed.visibleText).toContain('Confirm gradient');
    expect(parsed.visibleText).toContain('On image');
    expect(parsed.hiddenAfterVisible).toContain('Still hidden');
  });

  it('normalizes colors', () => {
    expect(normalizeColor('#FFF')).toBe('#ffffff');
    expect(normalizeColor('rgb(255, 255, 255)')).toBe('#ffffff');
    expect(normalizeColor('White')).toBe('#ffffff');
    expect(normalizeColor('var(--x)')).toBeNull();
  });
});

describe('eml loader', () => {
  it('builds the adapter input shape from a fixture', async () => {
    const input = await loadEml('clean-newsletter.eml');
    expect(input.from).toBe('"Example News" <news@example.com>');
    expect(input.replyTo).toBe('support@help.example.com');
    expect(input.headerBlock).toContain('Authentication-Results: mx.google.com;');
    expect(input.headerBlock).not.toContain('<html>');
    expect(input.html).toContain('digest');
  });
});

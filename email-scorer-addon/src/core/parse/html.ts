// One streaming pass over the HTML body with htmlparser2 (D-18): links, visible text and hidden text.
// The parser decodes entities and accepts unquoted attributes, and it does not recurse, so deep
// nesting cannot overflow the stack. Only inline styles are read; <style> class rules and external
// CSS are a stated limitation (D-25).
import { Parser } from 'htmlparser2';

export type Link = { href: string; text: string };

export type ParsedHtml = {
  links: Link[];
  /** Text a reader can see, with block boundaries as newlines. */
  visibleText: string;
  /** Hidden text that appears before any visible text (a possible preheader). */
  hiddenBeforeVisible: string;
  /** Hidden text after the first visible text. */
  hiddenAfterVisible: string;
};

type Frame = {
  tag: string;
  hidden: boolean;
  color: string | null;
  background: string | null;
};

const SKIPPED = new Set(['style', 'script', 'head', 'title', 'noscript', 'template']);
const BLOCK = new Set([
  'p', 'div', 'br', 'tr', 'li', 'ul', 'ol', 'table', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'blockquote', 'section', 'article', 'header', 'footer', 'hr', 'center',
]);
// Email clients render text on white unless told otherwise; white text with no background is hidden.
const DEFAULT_BACKGROUND = '#ffffff';
const NAMED_COLORS: Record<string, string> = {
  white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff',
  yellow: '#ffff00', gray: '#808080', grey: '#808080', silver: '#c0c0c0', transparent: 'transparent',
};
// Zero-width and invisible characters, ignored when deciding whether text is "visible".
const INVISIBLE = /[\s\u200b-\u200d\u2060\ufeff\u00ad\u2007]|\u034f/g;

function parseStyle(style: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!style) return map;
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon <= 0) continue;
    const name = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).replace(/!important/i, '').trim().toLowerCase();
    map.set(name, value);
  }
  return map;
}

/** Normalizes #fff, #ffffff, rgb(255,255,255) and a few names to #rrggbb. Unknown forms return null. */
export function normalizeColor(value: string | undefined): string | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  if (NAMED_COLORS[v]) return NAMED_COLORS[v];
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v);
  if (rgb) {
    if (rgb[4] !== undefined && Number(rgb[4]) === 0) return 'transparent';
    return '#' + [rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('');
  }
  return null;
}

function isTinyFont(value: string | undefined): boolean {
  if (value === undefined) return false;
  const match = /^(-?[\d.]+)\s*(px|pt|em|rem|%)?$/.exec(value);
  if (!match) return false;
  const size = Number(match[1]);
  if (size <= 0) return true;
  // 1px or less is unreadable; relative units are only judged when zero.
  return (match[2] === undefined || match[2] === 'px' || match[2] === 'pt') && size <= 1;
}

function hiddenByStyle(style: Map<string, string>, attribs: Record<string, string>): boolean {
  if (style.get('display') === 'none') return true;
  const visibility = style.get('visibility');
  if (visibility === 'hidden' || visibility === 'collapse') return true;
  const opacity = style.get('opacity');
  if (opacity !== undefined && Number(opacity) === 0) return true;
  if (isTinyFont(style.get('font-size'))) return true;
  const maxHeight = style.get('max-height');
  if (maxHeight !== undefined && parseFloat(maxHeight) === 0 && style.get('overflow') === 'hidden') return true;
  if (style.get('mso-hide') === 'all') return true;
  if ('hidden' in attribs) return true;
  return false;
}

/**
 * The background an element sets: a #rrggbb color, `null` when it sets one we cannot read
 * (an image or gradient), or `undefined` when it sets none and inherits its parent's (D-35).
 */
function backgroundFrom(style: Map<string, string>, attribs: Record<string, string>): string | null | undefined {
  if (style.has('background-image') || attribs.background) return null;
  const inherit = (color: string | null): string | null | undefined => (color === 'transparent' ? undefined : color);
  const fromStyle = normalizeColor(style.get('background-color'));
  if (fromStyle) return inherit(fromStyle);
  // The `background` shorthand: a single color is read; anything else (url(), a gradient) is unknown.
  const shorthand = style.get('background');
  if (shorthand !== undefined) {
    if (shorthand === 'none') return undefined;
    const color = normalizeColor(shorthand);
    return color ? inherit(color) : null;
  }
  const attr = normalizeColor(attribs.bgcolor);
  return attr ? inherit(attr) : undefined;
}

export function parseHtml(html: string): ParsedHtml {
  const stack: Frame[] = [{ tag: '#root', hidden: false, color: null, background: DEFAULT_BACKGROUND }];
  const links: Link[] = [];
  let currentLink: Link | null = null;
  let skipDepth = 0;
  let visible = '';
  let hiddenBefore = '';
  let hiddenAfter = '';
  let seenVisible = false;

  const top = (): Frame => stack[stack.length - 1] as Frame;
  const separate = (): void => {
    visible += '\n';
  };

  const parser = new Parser(
    {
      onopentag(tag, attribs) {
        if (SKIPPED.has(tag)) skipDepth += 1;
        const parent = top();
        const style = parseStyle(attribs.style);
        const color = normalizeColor(style.get('color')) ?? (tag === 'font' ? normalizeColor(attribs.color) : null) ?? parent.color;
        const own = backgroundFrom(style, attribs);
        const background = own === undefined ? parent.background : own;
        const hidden = parent.hidden || hiddenByStyle(style, attribs);
        stack.push({ tag, hidden, color, background });
        if (BLOCK.has(tag)) separate();
        if (tag === 'a') currentLink = { href: attribs.href ?? '', text: '' };
      },
      ontext(text) {
        if (skipDepth > 0) return;
        const frame = top();
        const sameColor =
          frame.color !== null && frame.background !== null && frame.color !== 'transparent' && frame.color === frame.background;
        const hidden = frame.hidden || sameColor || frame.color === 'transparent';
        if (hidden) {
          if (seenVisible) hiddenAfter += text;
          else hiddenBefore += text;
          return;
        }
        visible += text;
        // Link text is what the reader sees: hidden text inside a link must not change it.
        if (currentLink) currentLink.text += text;
        if (text.replace(INVISIBLE, '') !== '') seenVisible = true;
      },
      onclosetag(tag) {
        if (SKIPPED.has(tag) && skipDepth > 0) skipDepth -= 1;
        if (tag === 'a' && currentLink) {
          links.push({ href: currentLink.href.trim(), text: currentLink.text.replace(/\s+/g, ' ').trim() });
          currentLink = null;
        }
        // Pop up to the matching tag; htmlparser2 already closes implied tags in order.
        for (let i = stack.length - 1; i > 0; i -= 1) {
          if ((stack[i] as Frame).tag === tag) {
            stack.length = i;
            break;
          }
        }
        if (BLOCK.has(tag)) separate();
      },
    },
    { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true },
  );
  parser.write(html);
  parser.end();
  if (currentLink) links.push({ href: (currentLink as Link).href.trim(), text: (currentLink as Link).text.trim() });

  return { links, visibleText: visible, hiddenBeforeVisible: hiddenBefore, hiddenAfterVisible: hiddenAfter };
}

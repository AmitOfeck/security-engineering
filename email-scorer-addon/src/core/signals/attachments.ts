// Signal 5, risky attachment types (D-1, D-8, D-24). Judged by name and declared type only;
// the attachment is never opened or read.
import type { Context, SignalOutput } from '../context';
import type { Finding } from '../types';

const HTML_OR_SVG_EXT = new Set(['html', 'htm', 'shtml', 'xhtml', 'svg', 'svgz']);
const HTML_OR_SVG_TYPES = new Set(['text/html', 'application/xhtml+xml', 'image/svg+xml']);
const MACRO_EXT = new Set(['docm', 'dotm', 'xlsm', 'xltm', 'xlam', 'pptm', 'potm', 'ppam', 'ppsm', 'sldm']);
const DISK_IMAGE_EXT = new Set(['iso', 'img', 'vhd', 'vhdx', 'dmg']);
const DISK_IMAGE_TYPES = new Set(['application/x-iso9660-image', 'application/x-apple-diskimage']);
// Extensions that run or render code; dangerous as the real (last) extension of a double extension.
const EXECUTABLE_EXT = new Set(['exe', 'scr', 'js', 'vbs', 'bat', 'cmd', 'lnk', 'hta', 'jar']);
// Harmless-looking extensions used as the decoy in a double extension.
const DECOY_EXT = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'csv', 'jpg', 'jpeg', 'png', 'gif', 'zip', 'mp3', 'mp4', 'wav']);
/** Bidirectional control characters (D-24). */
const BIDI = /[\u202a-\u202e\u2066-\u2069\u200e\u200f]/;

function extensions(name: string): string[] {
  return name.trim().replace(/[.\s]+$/, '').toLowerCase().split('.').slice(1);
}

function classify(name: string, contentType: string): Pick<Finding, 'rule' | 'points'> | null {
  const exts = extensions(name);
  const last = exts[exts.length - 1] ?? '';
  const previous = exts[exts.length - 2] ?? '';
  const type = contentType.toLowerCase().split(';')[0]?.trim() ?? '';
  const risky = HTML_OR_SVG_EXT.has(last) || MACRO_EXT.has(last) || DISK_IMAGE_EXT.has(last) || EXECUTABLE_EXT.has(last);

  if (BIDI.test(name) || (risky && DECOY_EXT.has(previous))) return { rule: 'attachments.disguisedName', points: 35 };
  if (HTML_OR_SVG_EXT.has(last) || HTML_OR_SVG_TYPES.has(type)) return { rule: 'attachments.htmlOrSvg', points: 30 };
  if (MACRO_EXT.has(last) || type.includes('macroenabled') || DISK_IMAGE_EXT.has(last) || DISK_IMAGE_TYPES.has(type)) {
    return { rule: 'attachments.macroOrDiskImage', points: 20 };
  }
  return null;
}

export function attachmentsSignal(ctx: Context): SignalOutput {
  const findings: Finding[] = [];
  for (const attachment of ctx.input.attachments) {
    const hit = classify(attachment.name, attachment.contentType);
    if (hit) findings.push({ category: 'attachments', ...hit, evidence: [{ kind: 'name', value: attachment.name }], source: 'builtin' });
  }
  return { findings, info: [] };
}

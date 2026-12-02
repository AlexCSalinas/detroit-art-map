import { marked } from 'marked';
import citations from './content/citations.json';
import type { Citation } from './content/types';

export const CITES = citations as Citation[];
const byKey = new Map(CITES.map((c) => [c.key, c]));
export const citeId = (key: string) => 'cite-' + key.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Turn "(Sharp 2024)" or "(Sharp 2024, 3; Green 2025)" into links to the Works Cited list.
 * Unknown keys are left as text and reported by `npm run check`.
 */
export function linkCitations(html: string): string {
  return html.replace(/\(([A-Z][^()]*?\b(?:\d{4}[a-z]?|n\.d\.)[^()]*)\)/g, (whole, inner: string) => {
    const parts = inner.split(/;\s*/);
    const linked = parts.map((p) => {
      const m = p.match(/^(.*?\b(?:\d{4}[a-z]?|n\.d\.))(.*)$/);
      if (!m || !byKey.has(m[1].trim())) return null;
      return `<a class="cite" href="#${citeId(m[1].trim())}">${esc(m[1].trim())}</a>${m[2]}`;
    });
    return linked.every(Boolean) ? `(${linked.join('; ')})` : whole;
  });
}

/** Markdown → HTML with citation links. Content is our own repo files, not user input. */
export function md(text: string, inline = false): string {
  const html = inline ? (marked.parseInline(text) as string) : (marked.parse(text) as string);
  return linkCitations(html);
}

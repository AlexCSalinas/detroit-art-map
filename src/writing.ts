/**
 * The student's own writing lives in Markdown files under src/content/writing/.
 * Each file is split into sections by "## Heading". HTML comments hold prompts and notes
 * and are never rendered. An empty section renders as a visible "to write" placeholder.
 */
const files = import.meta.glob('./content/writing/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface Doc { sections: Map<string, string>; prompts: Map<string, string> }

const norm = (h: string) => h.trim().toLowerCase();

export function parse(md: string): Doc {
  const sections = new Map<string, string>(), prompts = new Map<string, string>();
  const parts = md.split(/^## (.+)$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const raw = parts[i + 1] ?? '';
    const comments = [...raw.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1].trim()).join('\n\n');
    sections.set(norm(parts[i]), raw.replace(/<!--[\s\S]*?-->/g, '').trim());
    prompts.set(norm(parts[i]), comments);
  }
  return { sections, prompts };
}

export function doc(path: string): Doc {
  const md = files[`./content/writing/${path}.md`];
  return md ? parse(md) : { sections: new Map(), prompts: new Map() };
}

export function section(d: Doc, heading: string): { text: string; prompt: string } {
  return { text: d.sections.get(norm(heading)) ?? '', prompt: d.prompts.get(norm(heading)) ?? '' };
}

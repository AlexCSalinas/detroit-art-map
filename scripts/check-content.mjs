// Content checker: unfinished writing sections, unknown or unused citation keys.
// Usage: npm run check
import { readFileSync, existsSync } from 'node:fs';

const entries = JSON.parse(readFileSync('src/content/entries.json', 'utf8'));
const cites = JSON.parse(readFileSync('src/content/citations.json', 'utf8'));
const keys = new Set(cites.map((c) => c.key));
const used = new Set();
const problems = [], todo = [];

const CITE = /\(([A-Z][^()]*?\b(?:\d{4}[a-z]?|n\.d\.)[^()]*)\)/g;
function scan(text, where) {
  for (const m of text.matchAll(CITE)) for (const part of m[1].split(/;\s*/)) {
    const k = part.match(/^(.*?\b(?:\d{4}[a-z]?|n\.d\.))/)?.[1].trim();
    // skip parenthetical dates and places like "(Oct 16, 2025)" or "(Heidelberg and Mount Elliott, 1986)"
    if (!k || /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(k) || /,\s*\d{4}$/.test(k)) continue;
    if (keys.has(k)) used.add(k); else problems.push(`${where}: unknown citation key "${k}"`);
  }
}
function sections(path, required) {
  if (!existsSync(path)) { todo.push(`${path}: file missing`); return; }
  const md = readFileSync(path, 'utf8');
  const parts = md.split(/^## (.+)$/m);
  const have = new Map();
  for (let i = 1; i < parts.length; i += 2) have.set(parts[i].trim().toLowerCase(), (parts[i + 1] ?? '').replace(/<!--[\s\S]*?-->/g, '').trim());
  for (const h of required) {
    const t = have.get(h.toLowerCase());
    if (!t) todo.push(`${path} → ## ${h}`);
    else scan(t, `${path} ## ${h}`);
  }
}

for (const e of entries) {
  scan(e.background, `${e.id} background`);
  for (const v of Object.values(e.geographies)) scan(v, `${e.id} geographies`);
  for (const w of e.artistWords) scan(`(${w.cite})`, `${e.id} quote`);
  for (const c of e.connections) {
    if (!entries.some((x) => x.id === c.to)) problems.push(`${e.id}: connection to missing entry "${c.to}"`);
    if (c.cite) scan(`(${c.cite})`, `${e.id} connection`);
  }
  for (const p of e.places) if (p.cite) { if (!keys.has(p.cite)) problems.push(`${e.id}: place cites unknown "${p.cite}"`); else used.add(p.cite); }
  if (e.present) scan(e.present.text, `${e.id} present`);
  sections(`src/content/writing/entries/${e.id}.md`, ['Annotation', 'Question for continued engagement', 'Ethics note']);
}
sections('src/content/writing/intro.md', ['Purpose', 'Standpoint']);
sections('src/content/writing/ethics-guide.md', ['Questions to carry', 'Strategies']);
sections('src/content/writing/reflection.md', ['Starting position', 'Specific encounters', 'Map choices', 'Continuing responsibility']);

const unused = cites.filter((c) => !used.has(c.key)).map((c) => c.key);
console.log(`${entries.length} entries, ${cites.length} sources.`);
if (problems.length) console.log(`\nProblems (${problems.length}):\n  ` + problems.join('\n  '));
if (unused.length) console.log(`\nSources never cited on the page (fine for a bibliography, but consider citing them): ${unused.join(', ')}`);
console.log(todo.length ? `\nStill to write (${todo.length}):\n  ` + todo.join('\n  ') : '\nAll writing sections are filled in.');
process.exitCode = problems.length ? 1 : 0;

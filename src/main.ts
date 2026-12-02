import './styles.css';
import entriesRaw from './content/entries.json';
import { GEOS, type Entry, type Geo } from './content/types';
import { AtlasMap } from './map';
import { CITES, citeId, esc, md } from './render';
import { doc, section } from './writing';

const ENTRIES = entriesRaw as unknown as Entry[];
const $ = (id: string) => document.getElementById(id)!;

/** A section of the student's own writing, or a visible placeholder showing the prompt. */
function writing(path: string, heading: string, cls = ''): string {
  const { text, prompt } = section(doc(path), heading);
  if (text) return `<div class="mine ${cls}">${md(text)}</div>`;
  const hint = prompt.split('\n').filter((l) => l.trim() && !/^from your/i.test(l)).slice(0, 3).join(' ');
  return `<div class="todo ${cls}"><b>[to write: ${esc(heading.toLowerCase())}]</b>${hint ? `<span>${esc(hint)}</span>` : ''}<small>src/content/writing/${esc(path)}.md</small></div>`;
}

// ---------- intro ----------
const introDoc = doc('intro');
const title = [...introDoc.sections.keys()].length ? section(introDoc, 'title').text : '';
const fullTitle = title || 'More Than a Pin: Detroit Art In & Out of UMMA';
// The masthead already names the course, so the headline is the part before the colon, last word set in red italic.
const head = fullTitle.split(':')[0].trim().split(' ');
$('title').innerHTML = `${esc(head.slice(0, -1).join(' '))} <em>${esc(head.at(-1)!)}</em>`;
document.title = fullTitle;
$('purpose').innerHTML = writing('intro', 'Purpose');
$('standpoint').innerHTML = writing('intro', 'Standpoint');

// ---------- filters + legend ----------
let filter: Geo | null = null;
$('filters').innerHTML = `<button type="button" aria-pressed="true" data-geo="">All</button>` +
  GEOS.map((g) => `<button type="button" aria-pressed="false" data-geo="${g.id}" style="--c:${g.color}" title="${esc(g.question)}">${g.label}</button>`).join('');
$('legend').innerHTML = GEOS.map((g) => `<span style="--c:${g.color}"><i></i>${g.label}</span>`).join('');

// ---------- entries ----------
const byId = new Map(ENTRIES.map((e) => [e.id, e]));
$('entryList').innerHTML = ENTRIES.map((e, i) => entryHtml(e, i)).join('') || '<p class="todo"><b>[no entries yet]</b></p>';

function entryHtml(e: Entry, i: number): string {
  const geos = GEOS.filter((g) => e.geographies[g.id]);
  const withheld = e.places.filter((p) => p.precision === 'withhold');
  const [lead, ...more] = e.artistWords;
  const [hero, ...gallery] = e.images ?? [];
  const fig = (im: NonNullable<Entry['images']>[number], cls = '') => `<figure class="art ${cls}"><img src="${esc(im.src)}" alt="${esc(im.alt)}" loading="lazy"><figcaption>${md(im.credit, true)}${im.source ? ` <a href="${esc(im.source)}" target="_blank" rel="noopener">source</a>` : ''}</figcaption></figure>`;
  const mine = (h: string) => section(doc(`entries/${e.id}`), h).text;
  const missing = ['Annotation', 'Question for continued engagement', 'Ethics note'].filter((h) => !mine(h));
  const quote = (w: Entry['artistWords'][number]) => `<blockquote><p>${esc(w.quote)}</p><footer>${esc(w.speaker)} ${md(`(${w.cite})`, true)}</footer></blockquote>`;
  const fold = (label: string, body: string) => `<details class="fold"><summary>${label}</summary><div class="fold-body">${body}</div></details>`;
  return `
<article class="entry" id="e-${e.id}" data-id="${e.id}">
  <header class="entry-head">
    <span class="entry-num">${String(i + 1).padStart(2, '0')}</span>
    <div><h3>${esc(e.title)}</h3><p class="who">${esc(e.artists)}<span>${esc(e.year)}</span></p></div>
  </header>
  ${hero ? fig(hero, 'hero-img') : ''}
  ${lead ? quote(lead) : ''}
  ${mine('Annotation') ? `<div class="mine">${md(mine('Annotation'))}</div>` : ''}
  ${mine('Question for continued engagement') ? `<div class="mine question">${md(mine('Question for continued engagement'))}</div>` : ''}
  ${mine('Ethics note') ? `<aside class="ethics-note">${md(mine('Ethics note'))}</aside>` : ''}
  ${missing.length ? `<p class="todo"><b>[to write: ${missing.map((h) => h.toLowerCase()).join(' · ')}]</b><small>src/content/writing/entries/${e.id}.md</small></p>` : ''}
  ${geos.length ? `<div class="geos" data-entry="${e.id}">
    <div class="geo-tabs" role="tablist">${geos.map((g, j) => `<button type="button" role="tab" aria-selected="${j === 0}" data-geo="${g.id}" style="--c:${g.color}" title="${esc(g.question)}">${g.label}</button>`).join('')}</div>
    ${geos.map((g, j) => `<p class="geo-text" data-geo="${g.id}" ${j ? 'hidden' : ''}>${md(e.geographies[g.id]!, true)}</p>`).join('')}
  </div>` : ''}
  <div class="folds">
    ${fold('Background', `<p class="medium">${esc(e.medium)}</p>${md(e.background)}${e.present ? `<p class="present"><b>As of ${esc(e.present.asOf)}</b> ${md(e.present.text, true)}</p>` : ''}`)}
    ${gallery.length ? fold(`More images <span>${gallery.length}</span>`, `<div class="gallery">${gallery.map((g) => fig(g)).join('')}</div>`) : ''}
    ${more.length ? fold(`In their words <span>+${more.length}</span>`, more.map(quote).join('')) : ''}
    ${e.connections.length ? fold(`Read alongside <span>${e.connections.length}</span>`, `<ul class="alongside">${e.connections.map((c) => {
      const o = byId.get(c.to);
      return o ? `<li class="${c.status === 'sourced' ? 'sourced' : 'research'}"><a href="#e-${o.id}">${esc(o.title)}</a> ${md(c.reason + (c.cite ? ` (${c.cite})` : ''), true)}${c.status === 'sourced' ? '' : ' <em>needs research</em>'}</li>` : '';
    }).join('')}</ul>`) : ''}
    ${withheld.length || e.flags.length ? fold(`Not pinned &amp; research notes <span>${withheld.length + e.flags.length}</span>`,
      `${withheld.map((p) => `<p class="withheld"><b>Not pinned:</b> ${esc(p.name)}. ${esc(p.precisionReason ?? '')}</p>`).join('')}${e.flags.length ? `<ul class="flags">${e.flags.map((f) => `<li>${md(f, true)}</li>`).join('')}</ul>` : ''}`) : ''}
  </div>
</article>`;
}

// geography switcher inside each entry; the page-level filter also drives it
$('entryList').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('.geo-tabs button');
  if (b) showGeo(b.closest('.geos')!, b.dataset.geo!);
});
function showGeo(box: Element, g: string) {
  if (!box.querySelector(`.geo-text[data-geo=${g}]`)) return;
  box.querySelectorAll('.geo-tabs button').forEach((x) => x.setAttribute('aria-selected', String((x as HTMLElement).dataset.geo === g)));
  box.querySelectorAll<HTMLElement>('.geo-text').forEach((x) => { x.hidden = x.dataset.geo !== g; });
}

// index of entries
$('index').innerHTML = ENTRIES.map((e, i) => `<li><a href="#e-${e.id}"><span>${String(i + 1).padStart(2, '0')}</span><b>${esc(e.title)}</b><i>${esc(e.artists.split(/[;,]/)[0])}</i></a></li>`).join('');

// ---------- ethics guide + reflection ----------
$('ethicsGuide').innerHTML = `<div class="two">${writing('ethics-guide', 'Questions to carry')}${writing('ethics-guide', 'Strategies')}</div>`;
const V1 = [
  ['arrival.png', 'Version 1 arrival: a portal drops the visitor into an empty downtown at dusk.'],
  ['quiz-card.png', 'Each artwork became a single pavilion with a recall quiz.'],
  ['passport.png', 'Collecting every stamp completed a "Detroit Art Passport."'],
];
$('reflection').innerHTML = `
  <h3>Starting position</h3>
  <figure class="v1"><div class="shots">${V1.map(([f, c]) => `<figure><img src="/img/v1/${f}" alt="${esc(c)}" loading="lazy"><figcaption>${esc(c)}</figcaption></figure>`).join('')}</div>
  <figcaption>My first version of this project was a 3D walking game (archived in <code>legacy/3d-walk</code>).</figcaption></figure>
  ${writing('reflection', 'Starting position')}
  <h3>Specific encounters</h3>${writing('reflection', 'Specific encounters')}
  <h3>Map choices</h3>${writing('reflection', 'Map choices')}
  <h3>Continuing responsibility</h3>${writing('reflection', 'Continuing responsibility')}`;

// ---------- works cited ----------
const sorted = [...CITES].sort((a, b) => a.full.localeCompare(b.full));
$('cited').innerHTML = sorted.map((c) => `<li id="${citeId(c.key)}">${md(c.full, true)}${c.origin === 'additional' ? ' <span class="tag">+ added in map research</span>' : ''}</li>`).join('');

// ---------- map + scroll sync ----------
const atlas = new AtlasMap($('map'), ENTRIES, (id) => document.getElementById(`e-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
let current: string | null = null;
const io = new IntersectionObserver((items) => {
  const vis = items.filter((i) => i.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
  if (!vis) return;
  const id = (vis.target as HTMLElement).dataset.id!;
  if (id === current) return;
  current = id;
  document.querySelectorAll('.entry.active').forEach((n) => n.classList.remove('active'));
  vis.target.classList.add('active');
  atlas.focus(id);
}, { rootMargin: '-35% 0px -55% 0px' });
document.querySelectorAll('.entry').forEach((n) => io.observe(n));
new IntersectionObserver(([i]) => { if (i.isIntersecting && i.boundingClientRect.top > 0) { current = null; atlas.focus(null); atlas.overview(); } }).observe($('entries').querySelector('.how')!);

$('filters').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest('button');
  if (!b) return;
  filter = (b.dataset.geo || null) as Geo | null;
  $('filters').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  atlas.setFilter(filter);
  if (filter) document.querySelectorAll('.geos').forEach((box) => showGeo(box, filter!));
});
addEventListener('resize', () => atlas.invalidate());

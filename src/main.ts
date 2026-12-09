import './styles.css';
import entriesRaw from './content/entries.json';
import findsRaw from './content/finds.json';
import classmatesRaw from './content/classmates.json';
import { GEOS, type Classmate, type Entry, type Find, type Geo } from './content/types';
import { AtlasMap } from './map';
import { CITES, citeId, esc, md } from './render';
import { doc, section } from './writing';

const ENTRIES = entriesRaw as unknown as Entry[];
const FINDS = findsRaw as unknown as Find[];
const CLASS = (classmatesRaw as Classmate[]).slice().sort((a, b) => sortName(a).localeCompare(sortName(b)));
const $ = (id: string) => document.getElementById(id)!;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = (n: number) => String(n).padStart(2, '0');

/** A section of the student's own writing, or a visible placeholder showing the prompt. */
function writing(path: string, heading: string, cls = ''): string {
  const { text, prompt } = section(doc(path), heading);
  if (text) return `<div class="mine ${cls}">${md(text)}</div>`;
  const hint = prompt.split('\n').filter((l) => l.trim() && !/^from your/i.test(l)).slice(0, 3).join(' ');
  return `<div class="todo ${cls}"><b>[to write: ${esc(heading.toLowerCase())}]</b>${hint ? `<span>${esc(hint)}</span>` : ''}<small>src/content/writing/${esc(path)}.md</small></div>`;
}

// ---------- classmates: every borrowed source carries its finder's name ----------
function sortName(c: Classmate) { return c.name ? c.name.split(' ').slice(-1)[0] + c.name : 'zzz' + c.id; }
const classById = new Map(CLASS.map((c) => [c.id, c]));
const nameOf = (id: string) => classById.get(id)?.name ?? 'a classmate (name not on their PDF)';
const creditLink = (id: string) => `<a class="by" href="#credit-${esc(id)}">${esc(nameOf(id))}</a>`;
const list = (xs: string[]) => xs.length < 2 ? xs.join('') : xs.length === 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
const credit = (ids: string[]) => list(ids.map(creditLink));

/** Show the first paragraph; tuck the rest behind a "keep reading" toggle so the column stays skimmable. */
function gist(text: string, more = 'Keep reading'): string {
  const [first, ...rest] = text.split(/\n\s*\n/);
  return md(first) + (rest.length ? `<details class="more"><summary>${more}</summary>${md(rest.join('\n\n'))}</details>` : '');
}

// ---------- intro ----------
const introDoc = doc('intro');
const title = [...introDoc.sections.keys()].length ? section(introDoc, 'title').text : '';
const fullTitle = title || 'More Than a Pin: Detroit Art In & Out of UMMA';
// The masthead already names the course, so the headline is the part before the colon, last word set in red.
const head = fullTitle.split(':')[0].trim().split(' ');
$('title').innerHTML = `${esc(head.slice(0, -1).join(' '))} <em>${esc(head.at(-1)!)}</em>`;
document.title = fullTitle;
$('purpose').innerHTML = writing('intro', 'Purpose');
$('standpoint').innerHTML = writing('intro', 'Standpoint');

// ---------- opening film ----------
const film = $('filmVideo') as HTMLVideoElement;
const filmToggle = $('filmToggle');
const filmState = () => { filmToggle.textContent = film.paused ? '▶' : '❙❙'; filmToggle.setAttribute('aria-label', film.paused ? 'Play the animation' : 'Pause the animation'); };
const filmFlip = () => { if (film.paused) void film.play().catch(() => {}); else film.pause(); };
filmToggle.addEventListener('click', filmFlip);
film.addEventListener('click', filmFlip);
film.addEventListener('play', filmState);
film.addEventListener('pause', filmState);
film.addEventListener('error', () => $('film').classList.add('missing'), true);
$('filmReplay').addEventListener('click', () => { film.currentTime = 0; void film.play().catch(() => {}); });
if (!still) new IntersectionObserver(([i]) => { if (i.isIntersecting) void film.play().catch(() => {}); else film.pause(); }, { threshold: 0.35 }).observe(film);
filmState();

// ---------- filters + legend ----------
let filter: Geo | null = null;
$('filters').innerHTML = `<button type="button" aria-pressed="true" data-geo="">All</button>` +
  GEOS.map((g) => `<button type="button" aria-pressed="false" data-geo="${g.id}" style="--c:${g.color}" title="${esc(g.question)}">${g.label}</button>`).join('');
$('legend').innerHTML = GEOS.map((g) => `<span style="--c:${g.color}"><i></i>${g.label}</span>`).join('') + `<span class="lg-find"><i></i>Classmate's find</span>`;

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
  const fromClass = FINDS.filter((f) => f.alongside.some((a) => a.to === e.id));
  return `
<article class="entry stop" id="e-${e.id}" data-id="${e.id}">
  <header class="entry-head">
    <span class="entry-num">${pad(i + 1)}</span>
    <div><h3>${esc(e.title)}</h3><p class="who">${esc(e.artists)}<span>${esc(e.year)}</span></p></div>
  </header>
  ${hero ? fig(hero, 'hero-img') : ''}
  ${lead ? quote(lead) : ''}
  ${mine('Annotation') ? `<div class="mine">${gist(mine('Annotation'))}</div>` : ''}
  ${mine('Question for continued engagement') ? `<div class="mine question"><span class="q-label">A question I'm still carrying</span>${md(mine('Question for continued engagement'))}</div>` : ''}
  ${missing.length ? `<p class="todo"><b>[to write: ${missing.map((h) => h.toLowerCase()).join(' · ')}]</b><small>src/content/writing/entries/${e.id}.md</small></p>` : ''}
  ${geos.length ? `<div class="geos" data-entry="${e.id}">
    <p class="q-label">Five geographies: pick one</p>
    <div class="geo-tabs" role="tablist">${geos.map((g, j) => `<button type="button" role="tab" aria-selected="${j === 0}" data-geo="${g.id}" style="--c:${g.color}" title="${esc(g.question)}">${g.label}</button>`).join('')}</div>
    ${geos.map((g, j) => `<div class="geo-text" data-geo="${g.id}" ${j ? 'hidden' : ''}><p class="geo-q">${esc(g.question)}</p><p>${md(e.geographies[g.id]!, true)}</p></div>`).join('')}
  </div>` : ''}
  <div class="folds">
    ${mine('Ethics note') ? fold('Ethics note: what this entry leaves out', md(mine('Ethics note'))) : ''}
    ${fold('Background', `<p class="medium">${esc(e.medium)}</p>${md(e.background)}${e.present ? `<p class="present"><b>As of ${esc(e.present.asOf)}</b> ${md(e.present.text, true)}</p>` : ''}`)}
    ${gallery.length ? fold(`More images <span>${gallery.length}</span>`, `<div class="gallery">${gallery.map((g) => fig(g)).join('')}</div>`) : ''}
    ${more.length ? fold(`In their words <span>+${more.length}</span>`, more.map(quote).join('')) : ''}
    ${e.connections.length ? fold(`Read alongside <span>${e.connections.length}</span>`, `<ul class="alongside">${e.connections.map((c) => {
      const o = byId.get(c.to);
      return o ? `<li class="${c.status === 'sourced' ? 'sourced' : 'research'}"><a href="#e-${o.id}">${esc(o.title)}</a> ${md(c.reason + (c.cite ? ` (${c.cite})` : ''), true)}${c.status === 'sourced' ? '' : ' <em>needs research</em>'}</li>` : '';
    }).join('')}</ul>`) : ''}
    ${fromClass.length ? fold(`<i class="k-find"></i>From my classmates' bibliographies <span>${fromClass.length}</span>`, `<ul class="alongside from-class">${fromClass.map((f) => `<li><a href="#f-${f.id}">${esc(f.title)}</a> ${md(f.alongside.find((a) => a.to === e.id)!.reason, true)} <span class="by-line">Found by ${credit(f.foundBy)}.</span></li>`).join('')}</ul>`) : ''}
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
$('index').innerHTML = ENTRIES.map((e, i) => `<li><a href="#e-${e.id}"><span>${pad(i + 1)}</span><b>${esc(e.title)}</b><i>${esc(e.artists.split(/[;,]/)[0])}</i></a></li>`).join('');

// ---------- found by the class ----------
$('findsIntro').innerHTML = `<div class="mine">${gist(section(doc('class'), 'Found by the class').text, 'How I chose them')}</div>`;
$('findsIndex').innerHTML = FINDS.map((f) => `<li><a href="#f-${f.id}"><span class="dia"></span><b>${esc(f.title)}</b><i>${esc(list(f.foundBy.map(nameOf)))}</i></a></li>`).join('');
$('findList').innerHTML = FINDS.map(findHtml).join('');
$('findsCount').textContent = `(${FINDS.length})`;

function findHtml(f: Find, i: number): string {
  const geo = GEOS.find((g) => g.id === f.geo)!;
  const where = f.place.precision === 'withhold'
    ? `<b>Not pinned</b> ${esc(f.place.name)}. ${esc(f.place.reason ?? '')}`
    : `<b>${f.place.precision === 'area' ? 'General area' : 'On the map'}</b> ${esc(f.place.name)}${f.place.reason ? `. ${esc(f.place.reason)}` : ''}`;
  return `
<article class="find stop" id="f-${f.id}" data-id="find:${f.id}">
  <p class="found"><span class="chip">found by ${credit(f.foundBy)}</span><span class="kind">${esc(f.kind)}</span><span class="kind geo" style="--c:${geo.color}">${geo.label} geography</span></p>
  <header class="entry-head">
    <span class="entry-num">${String.fromCharCode(65 + (i % 26))}</span>
    <div><h3>${esc(f.title)}</h3><p class="who">${esc(f.who)}<span>${esc(f.year)}</span></p></div>
  </header>
  ${f.youtube ? `<button type="button" class="yt" data-yt="${esc(f.youtube)}" style="background-image:url(https://i.ytimg.com/vi/${esc(f.youtube)}/hqdefault.jpg)" aria-label="Play the video here: ${esc(f.title)}"><span>▶ Play it here</span></button>` : ''}
  ${f.quote ? `<blockquote><p>${esc(f.quote.text)}</p><footer>${esc(f.quote.speaker)} ${md(`(${f.quote.cite})`, true)}</footer></blockquote>` : ''}
  <div class="mine">${md(f.why)}</div>
  <div class="folds">
    <details class="fold"><summary>The facts, and where it is</summary><div class="fold-body"><p class="note">${md(f.note, true)}</p><p class="place">${where}</p></div></details>
    ${f.alongside.length ? `<details class="fold"><summary>Talks to my entries <span>${f.alongside.length}</span></summary><div class="fold-body"><ul class="alongside">${f.alongside.map((a) => { const o = byId.get(a.to); return o ? `<li><a href="#e-${o.id}">${esc(o.title)}</a> ${md(a.reason, true)}</li>` : ''; }).join('')}</ul></div></details>` : ''}
  </div>
  <p class="find-go"><a class="btn solid" href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.cta)} ↗</a><a class="cite-jump" href="#${citeId(f.cite)}">full citation</a></p>
</article>`;
}

// play a classmate's video in place, loaded only when asked for
$('findList').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('.yt');
  if (!b) return;
  stopTour();
  const frame = document.createElement('iframe');
  frame.className = 'yt-frame';
  frame.src = `https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0`;
  frame.title = b.getAttribute('aria-label') ?? 'Video';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  b.replaceWith(frame);
});

// ---------- tally ----------
const pinned = ENTRIES.reduce((n, e) => n + e.places.filter((p) => p.precision !== 'withhold' && p.lat != null).length, 0);
const held = ENTRIES.reduce((n, e) => n + e.places.filter((p) => p.precision === 'withhold').length, 0);
$('tally').innerHTML = `<b>${ENTRIES.length}</b> entries · <b>${pinned}</b> places pinned · <b>${held}</b> left off the map on purpose · <b>${FINDS.length}</b> found by classmates`;

// ---------- ethics guide + a question to carry ----------
$('ethicsGuide').innerHTML = `<div class="two"><div><h3>Questions to carry</h3>${writing('ethics-guide', 'Questions to carry')}</div><div><h3>Strategies</h3>${writing('ethics-guide', 'Strategies')}</div></div>`;
const QUESTIONS = ENTRIES.map((e) => ({ e, q: section(doc(`entries/${e.id}`), 'Question for continued engagement').text })).filter((x) => x.q);
let qi = Math.floor(Math.random() * Math.max(1, QUESTIONS.length));
function drawQuestion() {
  if (!QUESTIONS.length) { $('carry').hidden = true; return; }
  const { e, q } = QUESTIONS[qi % QUESTIONS.length];
  $('carry').innerHTML = `<p class="q-label">Take one with you · question ${(qi % QUESTIONS.length) + 1} of ${QUESTIONS.length}</p><div class="carry-q">${md(q)}</div><p class="carry-from">from <a href="#e-${e.id}">${esc(e.title)}</a></p><button type="button" class="btn" id="carryNext">Hand me another ↻</button>`;
}
drawQuestion();
$('carry').addEventListener('click', (ev) => { if ((ev.target as HTMLElement).closest('#carryNext')) { qi++; drawQuestion(); ($('carryNext') as HTMLButtonElement).focus(); } });

// ---------- reflection ----------
const V1 = [
  ['arrival.png', 'Version 1 arrival: a portal drops the visitor into an empty downtown at dusk.'],
  ['quiz-card.png', 'Each artwork became a single pavilion with a recall quiz.'],
  ['passport.png', 'Collecting every stamp completed a "Detroit Art Passport."'],
];
$('reflection').innerHTML = `
  <h3>Starting position</h3>
  <figure class="compare" id="compare" style="--x:50%">
    <div class="compare-stage">
      <img src="/img/v2/map.png" alt="Version 2: this map. An entry beside a map with lines running from one museum to several other places." loading="lazy">
      <img class="top" src="/img/v1/arrival.png" alt="Version 1: a 3D game. A figure stands in an empty downtown at dusk." loading="lazy">
      <span class="tag-l">Version 1 · the game</span><span class="tag-r">Version 2 · this map</span>
      <i class="compare-line"></i>
      <input type="range" min="0" max="100" value="50" aria-label="Drag to compare version 1 with version 2">
    </div>
    <figcaption><b>Drag the handle.</b> Left: my first version, a 3D walking game where a portal dropped you into an empty downtown. Right: this map.</figcaption>
  </figure>
  ${writing('reflection', 'Starting position')}
  <figure class="v1"><div class="shots">${V1.map(([f, c]) => `<figure><img src="/img/v1/${f}" alt="${esc(c)}" loading="lazy"><figcaption>${esc(c)}</figcaption></figure>`).join('')}</div>
  <figcaption>Version 1 is archived in <code>legacy/3d-walk</code>.</figcaption></figure>
  <h3>Specific encounters</h3>${writing('reflection', 'Specific encounters')}
  <h3>Map choices</h3>${writing('reflection', 'Map choices')}
  <h3>What I do differently now</h3>${writing('reflection', 'What I do differently now')}
  <h3>Continuing responsibility</h3>${writing('reflection', 'Continuing responsibility')}`;
const cmp = $('compare');
cmp.querySelector('input')!.addEventListener('input', (ev) => cmp.style.setProperty('--x', `${(ev.target as HTMLInputElement).value}%`));
cmp.querySelectorAll('img').forEach((im) => im.addEventListener('error', () => cmp.classList.add('missing')));

// ---------- credit: the class's bibliographies ----------
$('creditsIntro').innerHTML = writing('class', 'Credit');
const citeByKey = new Map(CITES.map((c) => [c.key, c]));
$('creditList').innerHTML = CLASS.map((c) => {
  const finds = FINDS.filter((f) => f.foundBy.includes(c.id));
  const findKeys = new Set(finds.map((f) => f.cite));
  const also = CITES.filter((x) => x.via?.includes(c.id) && !findKeys.has(x.key) && x.origin === 'classmate');
  const shared = (c.shared ?? []).filter((k) => citeByKey.has(k));
  if (!finds.length && !also.length && !shared.length) return '';
  return `<li id="credit-${esc(c.id)}">
    <h3>${esc(c.name ?? c.label ?? 'A classmate')}</h3>
    ${finds.length ? `<p class="q-label">On the map</p><ul>${finds.map((f) => `<li><a href="#f-${f.id}"><span class="dia"></span>${esc(f.title)}</a> <a class="cite" href="#${citeId(f.cite)}">${esc(f.cite)}</a></li>`).join('')}</ul>` : ''}
    ${also.length ? `<p class="q-label">Also cited in my writing</p><ul>${also.map((x) => `<li><a class="cite" href="#${citeId(x.key)}">${esc(x.key)}</a></li>`).join('')}</ul>` : ''}
    ${shared.length ? `<p class="q-label">We both read</p><ul>${shared.map((k) => `<li><a class="cite" href="#${citeId(k)}">${esc(k)}</a></li>`).join('')}</ul>` : ''}
  </li>`;
}).join('');

// ---------- works cited ----------
const sorted = [...CITES].sort((a, b) => a.full.localeCompare(b.full));
$('citedKey').innerHTML = `${CITES.length} sources. <span class="tag">+ added in map research</span> marks sources beyond my own bibliography; <span class="tag find-tag">via a classmate</span> marks sources I found in a classmate's annotated bibliography, with their name.`;
$('cited').innerHTML = sorted.map((c) => `<li id="${citeId(c.key)}">${md(c.full, true)}${c.origin === 'additional' ? ' <span class="tag">+ added in map research</span>' : ''}${c.via?.length ? ` <span class="tag find-tag">${c.origin === 'classmate' ? 'via' : 'also in'} the ${c.via.length > 1 ? 'bibliographies' : 'bibliography'} of ${credit(c.via)}</span>` : ''}</li>`).join('');

// ---------- map + scroll sync ----------
const stops = [...document.querySelectorAll<HTMLElement>('.stop')];
const stopTitle = (el: HTMLElement) => el.querySelector('h3')?.textContent ?? '';
const goTo = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
const atlas = new AtlasMap($('map'), ENTRIES, FINDS, (ids) => list(ids.map(nameOf)), (id) => goTo(document.getElementById(id.startsWith('find:') ? `f-${id.slice(5)}` : `e-${id}`)));
let current: string | null = null;
const io = new IntersectionObserver((items) => {
  const vis = items.filter((i) => i.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
  if (!vis) return;
  const id = (vis.target as HTMLElement).dataset.id!;
  if (id === current) return;
  current = id;
  document.querySelectorAll('.stop.active').forEach((n) => n.classList.remove('active'));
  vis.target.classList.add('active');
  atlas.focus(id);
  where();
}, { rootMargin: '-35% 0px -55% 0px' });
stops.forEach((n) => io.observe(n));
new IntersectionObserver(([i]) => { if (i.isIntersecting && i.boundingClientRect.top > 0) { current = null; document.querySelectorAll('.stop.active').forEach((n) => n.classList.remove('active')); atlas.focus(null); atlas.overview(); where(); } }).observe($('entries').querySelector('.how')!);
// the opening flight, once, the first time the map is properly on screen
const introIo = new IntersectionObserver(([i]) => { if (i.isIntersecting) { introIo.disconnect(); if (!current) atlas.intro(); } }, { threshold: 0.6 });
introIo.observe($('map'));

$('filters').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest('button');
  if (!b) return;
  filter = (b.dataset.geo || null) as Geo | null;
  $('filters').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  atlas.setFilter(filter);
  if (filter) document.querySelectorAll('.geos').forEach((box) => showGeo(box, filter!));
});
$('findsToggle').addEventListener('change', (ev) => atlas.setFinds((ev.target as HTMLInputElement).checked));
addEventListener('resize', () => atlas.invalidate());

// ---------- the tour: the map plays itself, one stop at a time ----------
const STOP_MS = 9000;
let timer: number | undefined;
/** Which stop the reader is at, measured from the page itself: the last stop whose top has passed the reading line. */
const idx = () => {
  const line = innerHeight * 0.45;
  let at = -1;
  stops.forEach((s, i) => { if (s.getBoundingClientRect().top <= line) at = i; });
  if (at >= 0 && at === stops.length - 1 && stops[at].getBoundingClientRect().bottom < 0) return -1; // scrolled past the map entirely
  return at;
};
function where() {
  const i = idx();
  $('tourWhere').innerHTML = i < 0 ? `<b>${stops.length} stops</b> · ${ENTRIES.length} entries, ${FINDS.length} finds` : `<b>${pad(i + 1)} / ${stops.length}</b> ${esc(stopTitle(stops[i]))}`;
}
function step(d: number) {
  const i = idx();
  const next = i < 0 ? (d > 0 ? 0 : stops.length - 1) : i + d;
  if (next < 0 || next >= stops.length) return false;
  goTo(stops[next]);
  return true;
}
function arm() {
  const bar = $('tourBar');
  bar.classList.remove('run');
  void bar.offsetWidth; // restart the progress line
  bar.classList.add('run');
  clearTimeout(timer);
  timer = window.setTimeout(() => { if (step(1)) arm(); else stopTour(); }, STOP_MS);
}
function startTour() {
  $('tour').classList.add('playing');
  $('tourPlay').setAttribute('aria-pressed', 'true');
  $('tourPlay').querySelector('.ico')!.textContent = '❙❙';
  $('tourPlay').querySelector('.txt')!.textContent = 'Pause';
  // begin where the reader is, or at the first stop
  const r = $('entries').getBoundingClientRect();
  if (idx() < 0 || r.top > innerHeight * 0.5 || r.bottom < 0) goTo(stops[0]);
  arm();
}
function stopTour() {
  clearTimeout(timer);
  timer = undefined;
  $('tour').classList.remove('playing');
  $('tourBar').classList.remove('run');
  $('tourPlay').setAttribute('aria-pressed', 'false');
  $('tourPlay').querySelector('.ico')!.textContent = '▶';
  $('tourPlay').querySelector('.txt')!.textContent = 'Play the map';
}
$('tourPlay').addEventListener('click', () => (timer ? stopTour() : startTour()));
$('tourPrev').addEventListener('click', () => { stopTour(); step(-1); });
$('tourNext').addEventListener('click', () => { stopTour(); step(1); });
$('tourRandom').addEventListener('click', () => { stopTour(); let n = Math.floor(Math.random() * stops.length); if (n === idx()) n = (n + 1) % stops.length; goTo(stops[n]); });
document.querySelectorAll('[data-act=tour]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); startTour(); }));
// the reader taking the wheel ends the tour
['wheel', 'touchmove'].forEach((t) => addEventListener(t, () => { if (timer) stopTour(); }, { passive: true }));
addEventListener('keydown', (ev) => {
  const t = ev.target as HTMLElement;
  if (ev.metaKey || ev.ctrlKey || ev.altKey || t.closest('input, textarea, select, #map, iframe, video')) return;
  if (ev.key === 'ArrowRight' || ev.key === 'j') { stopTour(); if (step(1)) ev.preventDefault(); }
  else if (ev.key === 'ArrowLeft' || ev.key === 'k') { stopTour(); if (step(-1)) ev.preventDefault(); }
  else if (ev.key === 'Escape' && timer) stopTour();
});
where();

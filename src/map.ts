import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { GEOS, type Entry, type Find, type Geo, type Place } from './content/types';
import { esc } from './render';

const geoColor = (g: Geo) => GEOS.find((x) => x.id === g)!.color;
const AREA_RADIUS = 650; // metres: deliberately coarse
const UMMA: [number, number] = [42.275591, -83.739838];
const DETROIT: [number, number] = [42.3314, -83.0458];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const ROLE: Record<Place['role'], string> = {
  made: 'Made', exhibited: 'Exhibited', encountered: 'Encountered', community: 'Community', history: 'History', funding: 'Funding', archive: 'Archive',
};

/** How a place's role reads as a label on the map. */
const HERE: Record<Place['role'], string> = {
  made: 'Made here', exhibited: 'Shown here', encountered: 'Encountered here', community: 'Community', history: 'History', funding: 'Funded from here', archive: 'Archived here',
};
const near = (p: { lat?: number; lon?: number }) => p.lat! > 41 && p.lat! < 46.5 && p.lon! > -87.5 && p.lon! < -82;
const SIDES: L.Direction[] = ['top', 'right', 'left', 'bottom'];

/** Short label for hover: the part of a place name before the first comma or bracket. */
const short = (name: string) => name.split(/[,(]/)[0].trim();

/** First drawable place: the entry's anchor for connection lines. */
export function anchor(e: Entry): [number, number] | null {
  const p = e.places.find((p) => p.precision !== 'withhold' && p.lat != null);
  return p ? [p.lat!, p.lon!] : null;
}

interface Drawn { entry: string; geo: Geo | 'link'; kind: 'line' | 'dot' | 'area'; layer: L.Path; base: L.PathOptions }

export class AtlasMap {
  private map: L.Map;
  private drawn: Drawn[] = [];
  private finds = new Map<string, { find: Find; marker: L.Marker | L.Circle }>();
  private pulses = L.layerGroup();
  private labels = L.layerGroup();
  private seeing: HTMLElement;
  private active: string | null = null;
  private filter: Geo | null = null;
  private findsOn = true;
  private all: L.LatLngBounds | null = null;
  private note: HTMLElement;
  private caption: HTMLElement;
  private token = 0;

  constructor(el: HTMLElement, private entries: Entry[], finds: Find[], private who: (ids: string[]) => string, private onPick: (id: string) => void) {
    this.map = L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true, zoomSnap: 0.25 });
    this.map.attributionControl.setPosition('topright'); // the legend owns the bottom edge
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      className: 'basemap',
    }).addTo(this.map);
    this.note = Object.assign(document.createElement('p'), { className: 'map-note', hidden: true });
    this.caption = Object.assign(document.createElement('p'), { className: 'map-caption', hidden: true });
    this.caption.setAttribute('aria-live', 'polite');
    this.seeing = Object.assign(document.createElement('aside'), { className: 'seeing' });
    this.seeing.setAttribute('aria-live', 'polite');
    el.parentElement!.append(this.note, this.caption, this.seeing);
    this.pulses.addTo(this.map);
    this.labels.addTo(this.map);
    // rows in the "what you're looking at" panel fly to their place
    this.seeing.addEventListener('click', (ev) => {
      const li = (ev.target as HTMLElement).closest<HTMLElement>('[data-ll]');
      if (!li) return;
      const [lat, lon] = li.dataset.ll!.split(',').map(Number);
      this.map.flyTo([lat, lon], Math.max(this.map.getZoom(), near({ lat, lon }) ? 14 : 6), { duration: still() ? 0 : 0.8 });
    });
    this.draw();
    this.drawFinds(finds);
    this.overview(false);
    this.explain(null);
    el.addEventListener('click', () => this.map.scrollWheelZoom.enable(), { once: true });
    // popup links jump to the entry instead of reloading the hash
    el.addEventListener('click', (ev) => {
      const a = (ev.target as HTMLElement).closest<HTMLAnchorElement>('a[data-entry]');
      if (a) { ev.preventDefault(); this.onPick(a.dataset.entry!); }
    });
  }

  private add(entry: string, geo: Drawn['geo'], kind: Drawn['kind'], layer: L.Path, base: L.PathOptions) {
    layer.addTo(this.map);
    this.drawn.push({ entry, geo, kind, layer, base });
  }

  private draw() {
    const pts: L.LatLngExpression[] = [];
    for (const e of this.entries) {
      const a = anchor(e);
      for (const p of e.places) {
        if (p.precision === 'withhold' || p.lat == null || p.lon == null) continue;
        const ll: [number, number] = [p.lat, p.lon];
        if (ll[0] > 41 && ll[0] < 46.5) pts.push(ll);
        const color = geoColor(p.geo);
        const popup = `<b>${esc(p.name)}</b><br><span class="pop-role">${ROLE[p.role]} · ${GEOS.find((g) => g.id === p.geo)!.label}</span><br><a href="#e-${e.id}" data-entry="${e.id}">${esc(e.title)} →</a>${p.precision === 'area' ? '<br><i>General area only</i>' : ''}`;
        const tip = `${esc(short(p.name))}<span>${esc(e.title)}</span>`;
        if (a && (a[0] !== ll[0] || a[1] !== ll[1])) {
          const base = { color, weight: 1.25, opacity: 0.7 };
          this.add(e.id, p.geo, 'line', L.polyline(arc(a, ll), { ...base, interactive: false }), base);
        }
        if (p.precision === 'area') {
          const base = { color, weight: 1.5, dashArray: '3 4', fillColor: color, fillOpacity: 0.18, opacity: 0.9 };
          const c = L.circle(ll, { radius: AREA_RADIUS, ...base }).bindPopup(popup).bindTooltip(tip, { className: 'tip', direction: 'top', sticky: true });
          c.on('click', () => this.onPick(e.id));
          this.add(e.id, p.geo, 'area', c, base);
        } else {
          const base = { color: '#111', weight: 1.5, fillColor: color, fillOpacity: 1, opacity: 1 };
          const m = L.circleMarker(ll, { radius: 6, ...base }).bindPopup(popup).bindTooltip(tip, { className: 'tip', direction: 'top', offset: [0, -6] });
          m.on('click', () => this.onPick(e.id));
          m.on('mouseover', () => m.setRadius(9)).on('mouseout', () => m.setRadius(6));
          this.add(e.id, p.geo, 'dot', m, base);
        }
      }
      // entry-to-entry connections ("read alongside")
      for (const c of e.connections) {
        const other = this.entries.find((x) => x.id === c.to);
        const b = other && anchor(other);
        if (!a || !b || e.id > c.to) continue; // draw each pair once
        const base = { color: '#ff3b1f', weight: 2, opacity: 0.8, dashArray: c.status === 'sourced' ? undefined : '6 6' };
        this.add(`${e.id}|${c.to}`, 'link', 'line', L.polyline(arc(a, b, 0.25), { ...base, interactive: false }), base);
      }
    }
    if (pts.length) this.all = L.latLngBounds(pts);
  }

  /** Sources found by classmates: a yellow paper diamond, so they never read as one of my own entries. */
  private drawFinds(finds: Find[]) {
    for (const f of finds) {
      const { lat, lon, precision } = f.place;
      if (precision === 'withhold' || lat == null || lon == null) continue;
      const ll: [number, number] = [lat, lon];
      const popup = `<b>${esc(f.title)}</b><br><span class="pop-role">Found by a classmate · ${GEOS.find((g) => g.id === f.geo)!.label}</span><br>${esc(short(f.place.name))}<br><a href="#f-${f.id}" data-entry="find:${f.id}">Read the note →</a>${precision === 'area' ? '<br><i>General area only</i>' : ''}`;
      const tip = `${esc(f.title)}<span>found by a classmate</span>`;
      let marker: L.Marker | L.Circle;
      if (precision === 'area') {
        marker = L.circle(ll, { radius: AREA_RADIUS, color: '#111', weight: 1.5, dashArray: '3 4', fillColor: '#edbd2e', fillOpacity: 0.35, className: 'find-area' });
      } else {
        marker = L.marker(ll, { icon: L.divIcon({ className: 'find-pin', html: '<i></i>', iconSize: [18, 18], iconAnchor: [9, 9] }), keyboard: false });
      }
      marker.bindPopup(popup).bindTooltip(tip, { className: 'tip', direction: 'top', offset: [0, -8] });
      marker.on('click', () => this.onPick(`find:${f.id}`));
      marker.addTo(this.map);
      this.finds.set(f.id, { find: f, marker });
    }
  }

  overview(animate = true) {
    if (this.all) this.map.fitBounds(this.all, { padding: [30, 30], animate });
    else this.map.setView(DETROIT, 11, { animate });
  }

  /**
   * Opening move, played once when the map first comes into view: start on the single pin at UMMA,
   * travel to Detroit, then pull back until every place is in frame. The route is the argument.
   */
  intro() {
    if (still() || this.active) return;
    const t = ++this.token;
    const step = (ms: number, fn: () => void) => setTimeout(() => { if (t === this.token && !this.active) fn(); }, ms);
    this.map.setView(UMMA, 12.5, { animate: false });
    this.say('Start with one pin: UMMA, Ann Arbor.');
    step(1500, () => { this.say('Detroit is 36 miles east.'); this.map.flyTo(DETROIT, 12, { duration: 2.6 }); });
    step(4800, () => { this.say('Every work on this map is a web of places. Scroll, or click any dot.'); this.overview(); this.drawOn(null); });
    step(9500, () => this.say(''));
  }

  private say(text: string) {
    this.caption.textContent = text;
    this.caption.hidden = !text;
  }

  focus(id: string | null) {
    this.active = id;
    const t = ++this.token;
    this.say('');
    this.restyle();
    this.pulses.clearLayers();
    this.labels.clearLayers();
    this.map.closePopup();
    this.explain(id);
    if (!id) return;
    if (id.startsWith('find:')) {
      const f = this.finds.get(id.slice(5));
      if (!f) return;
      const { lat, lon } = f.find.place;
      if (lat != null) {
        this.map.flyTo([lat, lon!], Math.max(13, Math.min(this.map.getZoom(), 14)), { duration: still() ? 0 : 0.8 });
        this.tag([lat, lon!], f.find.place.precision === 'area' ? 'Somewhere around here' : 'This is where', short(f.find.place.name), 'top', true);
      }
      return;
    }
    const e = this.entries.find((x) => x.id === id);
    // Frame the entry's Michigan places; far-off ones (a birthplace in Mississippi) stay drawn as lines leaving the frame.
    const places = e?.places.filter((p) => p.precision !== 'withhold' && p.lat != null && (!this.filter || p.geo === this.filter)) ?? [];
    const pts = places.filter(near).map((p) => [p.lat!, p.lon!] as [number, number]);
    for (const p of places) {
      L.circleMarker([p.lat!, p.lon!], { radius: 7, color: geoColor(p.geo) === '#111111' ? '#ff3b1f' : geoColor(p.geo), fill: false, weight: 1, interactive: false, className: 'pulse' }).addTo(this.pulses);
    }
    const lines = this.linesOf(id);
    if (!still()) for (const d of lines) d.layer.getElement()?.classList.add('pending');
    places.filter(near).forEach((p, i) => this.tag([p.lat!, p.lon!], HERE[p.role] + (p.precision === 'area' ? ' · general area' : ''), short(p.name), SIDES[i % SIDES.length]));
    const after = () => { if (t === this.token) this.drawOn(id); };
    this.map.once('moveend', after);
    setTimeout(after, 1100); // if the view did not need to move
    const duration = still() ? 0 : 0.8;
    if (pts.length === 1) this.map.flyTo(pts[0], 13, { duration });
    else if (pts.length) this.map.flyToBounds(L.latLngBounds(pts), { paddingTopLeft: [50, 70], paddingBottomRight: [50, 90], maxZoom: 14, duration });
  }

  /** A paper label pinned to a place, so a dot is never just a dot. */
  private tag(ll: [number, number], role: string, name: string, side: L.Direction, find = false) {
    L.tooltip({ permanent: true, direction: side, className: `place-label${find ? ' is-find' : ''}`, offset: side === 'top' ? [0, -10] : side === 'bottom' ? [0, 10] : side === 'right' ? [10, 0] : [-10, 0], interactive: false })
      .setLatLng(ll).setContent(`<b>${esc(role)}</b>${esc(name)}`).addTo(this.labels);
  }

  /** The panel on the map that says, in words, what is on screen right now. */
  private explain(id: string | null) {
    const row = (color: string, role: string, name: string, ll?: [number, number], extra = '') => `<li${ll ? ` data-ll="${ll[0]},${ll[1]}" tabindex="0"` : ''}><i style="--c:${color}"></i><span><b>${esc(role)}</b> ${esc(name)}${extra}</span></li>`;
    if (!id) {
      const n = this.entries.reduce((k, e) => k + e.places.filter((p) => p.precision !== 'withhold' && p.lat != null).length, 0);
      this.seeing.innerHTML = `<p class="q-label">What you're looking at</p><h4>The whole map</h4><ul>
        ${row('#111', 'Dots', `${n} places tied to ${this.entries.length} entries, coloured by kind of geography`)}
        ${row('dashed', 'Dashed circles', 'general areas, on purpose')}
        ${row('#ff3b1f', 'Red lines', 'entries to read alongside each other')}
        ${row('find', 'Yellow diamonds', `${this.finds.size} sources my classmates found`)}</ul>
        <p class="hint">Scroll to see one entry at a time.</p>`;
      return;
    }
    if (id.startsWith('find:')) {
      const f = this.finds.get(id.slice(5))?.find;
      if (!f) { this.seeing.innerHTML = `<p class="q-label">What you're looking at</p><h4>Nothing is pinned for this one</h4><p class="hint">This source has no single place. The note explains why.</p>`; return; }
      this.seeing.innerHTML = `<p class="q-label">What you're looking at</p><h4>${esc(f.title)}</h4><ul>
        ${row('find', f.place.precision === 'area' ? 'General area' : 'This is where', short(f.place.name), [f.place.lat!, f.place.lon!])}</ul>
        <p class="hint">Found by ${esc(this.who(f.foundBy))}. The faded dots are my own entries nearby.</p>`;
      return;
    }
    const e = this.entries.find((x) => x.id === id)!;
    const shown = e.places.filter((p) => p.precision !== 'withhold' && p.lat != null);
    const held = e.places.length - shown.length;
    const links = e.connections.map((c) => this.entries.find((x) => x.id === c.to)?.title).filter(Boolean);
    this.seeing.innerHTML = `<p class="q-label">What you're looking at</p><h4>${esc(e.title)}</h4><ul>
      ${shown.map((p) => row(p.precision === 'area' ? 'dashed' : geoColor(p.geo), HERE[p.role], short(p.name), [p.lat!, p.lon!], near(p) ? '' : ' <em>far off the frame: follow the line, or click</em>')).join('')}
      ${links.length ? row('#ff3b1f', 'Red lines', `read alongside ${links.join(', ')}`) : ''}</ul>
      ${held ? `<p class="hint">${held} more ${held === 1 ? 'place is' : 'places are'} left off the map on purpose. See “Not pinned” in the entry.</p>` : ''}`;
  }

  private linesOf(id: string | null) {
    return this.drawn.filter((d) => d.kind === 'line' && (!id || d.entry === id || d.entry.split('|').includes(id)));
  }

  /** Draw the lines of one entry (or all of them) as if inked by hand: solid lines run along their path, dashed ones fade up. */
  private drawOn(id: string | null) {
    for (const d of this.linesOf(id)) {
      const el = d.layer.getElement() as SVGPathElement | undefined;
      if (!el) continue;
      const wasPending = el.classList.contains('pending');
      el.classList.remove('pending');
      if (still() || (id && !wasPending)) continue;
      if (d.base.dashArray) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' }); continue; }
      const len = el.getTotalLength();
      el.animate([{ strokeDasharray: `${len}`, strokeDashoffset: `${len}` }, { strokeDasharray: `${len}`, strokeDashoffset: '0' }], { duration: Math.min(1400, 500 + len * 1.2), easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
  }

  setFilter(g: Geo | null) {
    this.filter = g;
    this.restyle();
    const shown = !g || this.entries.some((e) => e.places.some((p) => p.geo === g && p.precision !== 'withhold' && p.lat != null)) || [...this.finds.values()].some((f) => f.find.geo === g);
    const label = g && GEOS.find((x) => x.id === g)!.label.toLowerCase();
    this.note.textContent = shown ? '' : `Nothing to pin: the ${label} places in this map are withheld or not tied to one spot. Read the ${label} notes in each entry instead.`;
    this.note.hidden = shown;
  }

  setFinds(on: boolean) {
    this.findsOn = on;
    this.restyle();
  }

  private restyle() {
    for (const d of this.drawn) {
      const mine = !this.active || d.entry === this.active || d.entry.split('|').includes(this.active);
      const geoOk = !this.filter || d.geo === this.filter || (d.geo === 'link' && !this.filter);
      const show = geoOk && (d.geo !== 'link' || mine);
      const k = !show ? 0 : mine ? 1 : 0.22;
      d.layer.setStyle({ ...d.base, opacity: (d.base.opacity ?? 1) * k, fillOpacity: (d.base.fillOpacity ?? 0) * k });
      if (show && mine) d.layer.bringToFront();
    }
    for (const [id, { find, marker }] of this.finds) {
      const show = this.findsOn && (!this.filter || find.geo === this.filter);
      const mine = this.active === `find:${id}`;
      const el = marker.getElement() as HTMLElement | SVGElement | undefined;
      if (!el) continue;
      el.classList.toggle('off', !show);
      el.classList.toggle('dim', show && !!this.active && !mine);
      el.classList.toggle('on', mine);
      if (marker instanceof L.Marker) marker.setZIndexOffset(mine ? 1000 : 0);
    }
  }

  invalidate() { this.map.invalidateSize(); }
}

/** Gentle curve between two points so overlapping straight lines stay legible. */
function arc(a: [number, number], b: [number, number], bend = 0.15): [number, number][] {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const cx = mx - dy * bend, cy = my + dx * bend;
  const out: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    out.push([u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]);
  }
  return out;
}

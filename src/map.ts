import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { GEOS, type Entry, type Geo, type Place } from './content/types';
import { esc } from './render';

const geoColor = (g: Geo) => GEOS.find((x) => x.id === g)!.color;
const AREA_RADIUS = 650; // metres: deliberately coarse

const ROLE: Record<Place['role'], string> = {
  made: 'Made', exhibited: 'Exhibited', encountered: 'Encountered', community: 'Community', history: 'History', funding: 'Funding', archive: 'Archive',
};

/** First drawable place: the entry's anchor for connection lines. */
export function anchor(e: Entry): [number, number] | null {
  const p = e.places.find((p) => p.precision !== 'withhold' && p.lat != null);
  return p ? [p.lat!, p.lon!] : null;
}

interface Drawn { entry: string; geo: Geo | 'link'; layer: L.Path; base: L.PathOptions }

export class AtlasMap {
  private map: L.Map;
  private drawn: Drawn[] = [];
  private active: string | null = null;
  private filter: Geo | null = null;
  private all: L.LatLngBounds | null = null;
  private note: HTMLElement;

  constructor(el: HTMLElement, private entries: Entry[], private onPick: (id: string) => void) {
    this.map = L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
    this.map.attributionControl.setPosition('topright'); // the legend owns the bottom edge
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      className: 'basemap',
    }).addTo(this.map);
    this.note = Object.assign(document.createElement('p'), { className: 'map-note', hidden: true });
    el.parentElement!.append(this.note);
    this.draw();
    this.overview();
    el.addEventListener('click', () => this.map.scrollWheelZoom.enable(), { once: true });
  }

  private add(entry: string, geo: Drawn['geo'], layer: L.Path, base: L.PathOptions) {
    layer.addTo(this.map);
    this.drawn.push({ entry, geo, layer, base });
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
        if (a && (a[0] !== ll[0] || a[1] !== ll[1])) {
          const base = { color, weight: 1.25, opacity: 0.7 };
          this.add(e.id, p.geo, L.polyline(arc(a, ll), base), base);
        }
        if (p.precision === 'area') {
          const base = { color, weight: 1.5, dashArray: '3 4', fillColor: color, fillOpacity: 0.18, opacity: 0.9 };
          const c = L.circle(ll, { radius: AREA_RADIUS, ...base }).bindPopup(popup);
          c.on('click', () => this.onPick(e.id));
          this.add(e.id, p.geo, c, base);
        } else {
          const base = { color: '#111', weight: 1.5, fillColor: color, fillOpacity: 1, opacity: 1 };
          const m = L.circleMarker(ll, { radius: 6, ...base }).bindPopup(popup);
          m.on('click', () => this.onPick(e.id));
          this.add(e.id, p.geo, m, base);
        }
      }
      // entry-to-entry connections ("read alongside")
      for (const c of e.connections) {
        const other = this.entries.find((x) => x.id === c.to);
        const b = other && anchor(other);
        if (!a || !b || e.id > c.to) continue; // draw each pair once
        const base = { color: '#ff3b1f', weight: 2, opacity: 0.8, dashArray: c.status === 'sourced' ? undefined : '6 6' };
        this.add(e.id, 'link', L.polyline(arc(a, b, 0.25), base), base);
        this.drawn[this.drawn.length - 1].entry = `${e.id}|${c.to}`;
      }
    }
    if (pts.length) this.all = L.latLngBounds(pts);
  }

  overview() {
    if (this.all) this.map.fitBounds(this.all, { padding: [30, 30] });
    else this.map.setView([42.33, -83.05], 11);
  }

  focus(id: string | null) {
    this.active = id;
    this.restyle();
    if (!id) return;
    const e = this.entries.find((x) => x.id === id);
    // Frame the entry's Michigan places; far-off ones (a birthplace in Mississippi) stay drawn as lines leaving the frame.
    const near = (p: Place) => p.lat! > 41 && p.lat! < 46.5 && p.lon! > -87.5 && p.lon! < -82;
    const pts = e?.places.filter((p) => p.precision !== 'withhold' && p.lat != null && near(p) && (!this.filter || p.geo === this.filter)).map((p) => [p.lat!, p.lon!] as [number, number]) ?? [];
    if (pts.length === 1) this.map.flyTo(pts[0], 13, { duration: 0.8 });
    else if (pts.length) this.map.flyToBounds(L.latLngBounds(pts), { paddingTopLeft: [50, 50], paddingBottomRight: [50, 90], maxZoom: 14, duration: 0.8 });
  }

  setFilter(g: Geo | null) {
    this.filter = g;
    this.restyle();
    const shown = !g || this.entries.some((e) => e.places.some((p) => p.geo === g && p.precision !== 'withhold' && p.lat != null));
    const label = g && GEOS.find((x) => x.id === g)!.label.toLowerCase();
    this.note.textContent = shown ? '' : `Nothing to pin: the ${label} places in this map are withheld or not tied to one spot. Read the ${label} notes in each entry instead.`;
    this.note.hidden = shown;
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

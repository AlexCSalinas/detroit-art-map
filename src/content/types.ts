/** The five kinds of geography from the course prompts (IV.A.1). */
export type Geo = 'physical' | 'social' | 'historical' | 'material' | 'representational';

export const GEOS: { id: Geo; label: string; question: string; color: string }[] = [
  { id: 'physical', label: 'Physical', question: 'Where was it made, exhibited, performed, or encountered?', color: '#111111' },
  { id: 'social', label: 'Social', question: 'What relationships, organizations, audiences, or communities sustain it?', color: '#ff3b1f' },
  { id: 'historical', label: 'Historical', question: 'What earlier events, practices, or struggles help explain it?', color: '#2449d8' },
  { id: 'material', label: 'Material', question: 'How do materials, labor, funding, or resources move through it?', color: '#00866b' },
  { id: 'representational', label: 'Representational', question: 'What image of Detroit does it produce, complicate, or refuse?', color: '#e8318a' },
];

export type PlaceRole = 'made' | 'exhibited' | 'encountered' | 'community' | 'history' | 'funding' | 'archive';

/** How exactly a place is drawn. "withhold" draws nothing and explains why (prompt C.1.d). */
export type Precision = 'exact' | 'area' | 'withhold';

export interface Place {
  name: string;
  role: PlaceRole;
  /** Which geography this place belongs to. */
  geo: Geo;
  lat?: number;
  lon?: number;
  precision: Precision;
  precisionReason?: string;
  /** Citation key, e.g. "Sharp 2024". */
  cite?: string;
}

export interface Connection {
  to: string;
  reason: string;
  /** "sourced" = supported by a cited source; "needs research" = a link I see but haven't sourced (prompt A.2.b). */
  status: 'sourced' | 'needs research';
  cite?: string;
}

export interface Entry {
  id: string;
  title: string;
  artists: string;
  year: string;
  medium: string;
  places: Place[];
  /** Short factual notes per geography, with inline (Author Year) citations. */
  geographies: Partial<Record<Geo, string>>;
  background: string;
  artistWords: { quote: string; speaker: string; cite: string }[];
  connections: Connection[];
  /** Claims about present conditions, kept separate from history (prompt C.1.e). */
  present?: { text: string; asOf: string };
  /** Artwork images (used with the professor's permission for this class). First one leads the entry. */
  images?: { src: string; alt: string; credit: string; source?: string }[];
  /** Research notes: uncertainty, conflicting sources. Shown in a collapsed "research notes" box. */
  flags: string[];
}

export interface Citation {
  key: string;
  /** Full Works Cited entry (Chicago author-date), may contain *italics*. */
  full: string;
  url?: string;
  /** "student" = from my annotated bibliography; "additional" = found during map research. */
  origin: 'student' | 'additional';
}

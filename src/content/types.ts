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
  /** "student" = from my annotated bibliography; "additional" = found during map research; "classmate" = found in a classmate's annotated bibliography. */
  origin: 'student' | 'additional' | 'classmate';
  /** Classmate ids (see classmates.json) whose bibliographies list this source. Credit goes with the source wherever it appears. */
  via?: string[];
}

/** A classmate whose annotated bibliography this map draws on. */
export interface Classmate {
  id: string;
  /** Display name as written on their bibliography. null = the PDF carries no name. */
  name: string | null;
  /** What to show when there is no name. */
  label?: string;
  /** Sources of theirs that overlap with my own bibliography (citation keys). */
  shared?: string[];
}

export type FindKind = 'video' | 'interview' | 'poem' | 'article' | 'essay' | 'archive' | 'scholarship' | 'oral history';

/** A source from a classmate's bibliography, placed on the map and credited to them. */
export interface Find {
  id: string;
  kind: FindKind;
  title: string;
  /** Artist / people at the centre. */
  who: string;
  year: string;
  place: { name: string; lat?: number; lon?: number; precision: Precision; reason?: string };
  geo: Geo;
  /** Factual note with inline (Author Year) citations. */
  note: string;
  quote?: { text: string; speaker: string; cite: string };
  /** My own sentence or two on why this source belongs on this map. */
  why: string;
  /** Where the source can be read, watched or heard. */
  url: string;
  /** Label for the link button, e.g. "Watch on YouTube". */
  cta: string;
  /** Citation key of the source in citations.json. */
  cite: string;
  /** Classmate ids. */
  foundBy: string[];
  /** Entries of mine this source talks to. */
  alongside: { to: string; reason: string }[];
  /** YouTube video id, when the source is a video that can be played in place. */
  youtube?: string;
}

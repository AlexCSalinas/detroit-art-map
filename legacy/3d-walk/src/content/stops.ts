import raw from './stops.json';

export type PavilionStyle = 'panels' | 'dots' | 'kiln' | 'sphere' | 'wall';

export interface Quiz { question: string; options: string[]; correct: number }

export interface Stop {
  id: string;
  title: string;
  artist: string;
  year: string;
  /** Real-world location, shown on the card. */
  location: string;
  /** Card accent and pavilion ring colour. */
  accent: string;
  /** Abstract pavilion design; see scenes/pavilions.ts. */
  pavilion: PavilionStyle;
  /** Which part of the Detroit map the pavilion stands in (see scenes/detroit.ts DISTRICTS). */
  district: string;
  /** Pavilion position in Detroit scene metres [x, z] (x east, z south; Campus Martius is the origin). */
  position: [number, number];
  /** Direction the pavilion faces, degrees (0 = south, 90 = east, 180 = north, -90 = west). */
  facing?: number;
  body: string;
  /** Short observation bullets ("Look closer"). */
  lookCloser?: string[];
  /** One or two sentences connecting the work to Detroit history. */
  context?: string;
  /** Answer every question correctly to earn the stamp. */
  quizzes: Quiz[];
  sources: string[];
  /** Fact-check notes: claims that were softened, disputed or unverifiable. Not shown in game. */
  flags?: string[];
}

export const STOPS: Stop[] = raw as unknown as Stop[];

for (const s of STOPS) {
  if (!s.quizzes?.length) throw new Error(`stops.json: ${s.id} needs at least one quiz`);
  for (const q of s.quizzes) if (q.correct < 0 || q.correct >= q.options.length) throw new Error(`stops.json: bad correct index in ${s.id}`);
}

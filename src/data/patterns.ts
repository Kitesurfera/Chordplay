// Strumming patterns. Each step is an eighth note (or a third of a beat in 6/8).
// D = abajo, U = arriba, B = bajo (pulsa la nota grave), - = silencio (la mano sigue moviéndose)

export type Stroke = 'D' | 'U' | 'B' | '-';

export interface StrumPattern {
  id: string;
  name: string;
  desc: string;
  beats: number;
  steps: Stroke[];
  bpm: number;
  level: 1 | 2 | 3;
}

export const PATTERNS: StrumPattern[] = [
  { id: 'down4', name: 'Abajo en cada tiempo', desc: 'Cuatro rasgueos hacia abajo, uno por pulso. La base de todo.', beats: 4, steps: ['D', '-', 'D', '-', 'D', '-', 'D', '-'], bpm: 70, level: 1 },
  { id: 'downup', name: 'Abajo y arriba', desc: 'Corcheas continuas: abajo en el pulso, arriba en el contratiempo.', beats: 4, steps: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U'], bpm: 70, level: 1 },
  { id: 'pop', name: 'Pop / Isla', desc: 'El rasgueo más famoso: abajo, abajo-arriba, arriba-abajo-arriba.', beats: 4, steps: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], bpm: 80, level: 2 },
  { id: 'rock', name: 'Rock sencillo', desc: 'Empuje constante con acentos en 2 y 4.', beats: 4, steps: ['D', '-', 'D', 'U', 'D', '-', 'D', 'U'], bpm: 90, level: 2 },
  { id: 'folk', name: 'Folk: bajo y rasgueo', desc: 'Toca la nota grave del acorde y después rasguea.', beats: 4, steps: ['B', '-', 'D', 'U', 'B', '-', 'D', 'U'], bpm: 80, level: 2 },
  { id: 'offbeat', name: 'Contratiempo', desc: 'Solo hacia arriba entre los pulsos. Suena a reggae y ska.', beats: 4, steps: ['-', 'U', '-', 'U', '-', 'U', '-', 'U'], bpm: 80, level: 2 },
  { id: 'waltz', name: 'Vals (3/4)', desc: 'Un, dos, tres: bajo y dos rasgueos. Para canciones en 3/4.', beats: 3, steps: ['B', '-', 'D', 'U', 'D', 'U'], bpm: 90, level: 2 },
  { id: 'rumba', name: 'Rumbita', desc: 'Ritmo alegre con muchos arriba. Ideal para La Bamba.', beats: 4, steps: ['D', '-', 'D', 'U', 'D', 'U', 'D', 'U'], bpm: 100, level: 3 },
];

export const patternById = (id: string) => PATTERNS.find((p) => p.id === id) ?? PATTERNS[0];

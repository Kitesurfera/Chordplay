// Music tastes asked at onboarding. They choose the songs of each student's path.

export type TasteId = 'pop' | 'latino' | 'pop-es' | 'rock' | 'rock-es' | 'rumba' | 'cantautor' | 'folk' | 'clasicos' | 'infantil';

export interface Taste {
  id: TasteId;
  label: string;
  /** Artists the student will recognise (all of them have songs in the catalog). */
  examples: string;
  color: string;
}

export const TASTES: Taste[] = [
  { id: 'pop', label: 'Pop', examples: 'Ed Sheeran, Coldplay, Taylor Swift', color: '#ff4d7e' },
  { id: 'latino', label: 'Latino y urbano', examples: 'Juanes, Maná, Bad Bunny', color: '#ffb547' },
  { id: 'pop-es', label: 'Pop español', examples: 'Melendi, Amaral, Aitana', color: '#ff6b57' },
  { id: 'rock', label: 'Rock', examples: 'Oasis, Green Day, Eagles', color: '#8b7bff' },
  { id: 'rock-es', label: 'Rock en español', examples: 'Héroes del Silencio, Soda Stereo, Hombres G', color: '#5ab8ff' },
  { id: 'rumba', label: 'Rumba y flamenco', examples: 'Estopa, Gipsy Kings, Los Chichos', color: '#ff8a3d' },
  { id: 'cantautor', label: 'Cantautores', examples: 'Sabina, Serrat, Jorge Drexler', color: '#e0a3ff' },
  { id: 'folk', label: 'Folk e indie', examples: 'Vance Joy, The Lumineers, Vetusta Morla', color: '#2ee6a6' },
  { id: 'clasicos', label: 'Clásicos', examples: 'The Beatles, Elvis Presley, Bob Marley', color: '#ffd166' },
  { id: 'infantil', label: 'Infantil y tradicional', examples: 'Canciones populares de siempre', color: '#7bd88f' },
];

export const tasteById = (id: TasteId) => TASTES.find((t) => t.id === id);

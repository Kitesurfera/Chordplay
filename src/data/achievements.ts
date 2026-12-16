export interface Achievement {
  id: string;
  title: string;
  desc: string;
  icon: 'tuner' | 'flame' | 'chord' | 'star' | 'music' | 'ear' | 'bolt' | 'trophy' | 'spotify' | 'youtube' | 'target' | 'metronome';
  color: string;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-tune', title: 'Bien templado', desc: 'Afina todas las cuerdas por primera vez', icon: 'tuner', color: '#2ee6a6' },
  { id: 'first-lesson', title: 'Primer paso', desc: 'Completa tu primera lección', icon: 'star', color: '#ffb547' },
  { id: 'first-chord', title: 'Primer acorde', desc: 'Toca un acorde y que el micro lo reconozca', icon: 'chord', color: '#ff6b57' },
  { id: 'chords-5', title: 'Cinco dedos, cinco acordes', desc: 'Domina 5 acordes distintos', icon: 'chord', color: '#ff8a4c' },
  { id: 'chords-12', title: 'Docena perfecta', desc: 'Domina 12 acordes distintos', icon: 'trophy', color: '#ffcf5c' },
  { id: 'first-song', title: 'Primera canción', desc: 'Toca una canción entera', icon: 'music', color: '#8b7bff' },
  { id: 'songs-5', title: 'Repertorio', desc: 'Toca 5 canciones distintas', icon: 'music', color: '#a98bff' },
  { id: 'streak-3', title: 'En racha', desc: 'Practica 3 días seguidos', icon: 'flame', color: '#ff6b57' },
  { id: 'streak-7', title: 'Semana de fuego', desc: 'Practica 7 días seguidos', icon: 'flame', color: '#ff4d7e' },
  { id: 'streak-30', title: 'Imparable', desc: 'Practica 30 días seguidos', icon: 'flame', color: '#ff2e63' },
  { id: 'daily-goal', title: 'Meta cumplida', desc: 'Alcanza tu meta diaria de práctica', icon: 'target', color: '#2ee6a6' },
  { id: 'ear-10', title: 'Oído fino', desc: 'Acierta 10 seguidas en el entrenador de oído', icon: 'ear', color: '#5ab8ff' },
  { id: 'changes-30', title: 'Manos rápidas', desc: '30 cambios de acorde en un minuto', icon: 'bolt', color: '#ffb547' },
  { id: 'rhythm-90', title: 'Metrónomo humano', desc: '90% de precisión en el entrenador de ritmo', icon: 'metronome', color: '#2ee6a6' },
  { id: 'level-5', title: 'Juglar', desc: 'Llega al nivel 5', icon: 'trophy', color: '#ffcf5c' },
  { id: 'lessons-10', title: 'Estudiante aplicado', desc: 'Completa 10 lecciones', icon: 'star', color: '#ffb547' },
  { id: 'spotify', title: 'Mi música', desc: 'Añade una canción desde Spotify', icon: 'spotify', color: '#1ed760' },
  { id: 'youtube', title: 'Videoclub', desc: 'Añade una canción desde YouTube', icon: 'youtube', color: '#ff3b3b' },
];

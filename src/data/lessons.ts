// Learning paths. Videos are YouTube tutorials in Spanish by independent teachers
// (embedded with credit to their channel); every lesson also has an in-app demo.
import type { InstrumentId } from '../lib/instruments';

export type LessonKind = 'intro' | 'tune' | 'strings' | 'chord' | 'changes' | 'strum' | 'progression' | 'song';

export interface Video {
  id: string;
  author: string;
  title: string;
}

export interface Lesson {
  id: string;
  title: string;
  subtitle: string;
  kind: LessonKind;
  video?: Video;
  chord?: string;
  chords?: string[];
  pattern?: string;
  /** Song lessons: fallback song when `pick` is off. */
  song?: string;
  /** Song lessons: the song is chosen for each student by their tastes and the chords learned. */
  pick?: boolean;
  tips: string[];
  xp: number;
}

export interface Unit {
  id: string;
  title: string;
  subtitle: string;
  color: string;
  lessons: Lesson[];
}

const v = (id: string, author: string, title: string): Video => ({ id, author, title });

export const COURSES: Record<InstrumentId, Unit[]> = {
  guitar: [
    {
      id: 'g1',
      title: 'Primeros pasos',
      subtitle: 'Conoce tu guitarra y ponla a punto',
      color: '#ff6b57',
      lessons: [
        {
          id: 'g1-intro',
          title: 'Conoce tu guitarra',
          subtitle: 'Partes, postura y nombres de las cuerdas',
          kind: 'intro',
          video: v('NYT82BPdDEc', 'Crea Tu Música', 'Guitarra desde cero · Clase 1'),
          tips: [
            'Las cuerdas se numeran de la más fina (1ª, Mi agudo) a la más gruesa (6ª, Mi grave).',
            'De grave a agudo suenan Mi · La · Re · Sol · Si · Mi. Truco: «Mi Lado Rebelde Sólo Sale Mintiendo».',
            'Siéntate recta, con la guitarra apoyada en la pierna y el mástil un poco hacia arriba.',
            'Presiona justo detrás del traste, con la punta de los dedos y el pulgar detrás del mástil.',
          ],
          xp: 20,
        },
        {
          id: 'g1-tune',
          title: 'Afina tu guitarra',
          subtitle: 'Usa el afinador con micrófono',
          kind: 'tune',
          video: v('12gpKeSUvHk', 'Tus Clases De Guitarra', 'Cómo afinar una guitarra'),
          tips: [
            'Toca una cuerda cada vez y deja que suene.',
            'Si la aguja está a la izquierda (grave), aprieta la clavija; si está a la derecha (agudo), aflójala.',
            'Afina siempre subiendo hacia la nota: si te pasas, baja un poco y vuelve a subir.',
          ],
          xp: 30,
        },
        {
          id: 'g1-strings',
          title: 'Cuerdas al aire',
          subtitle: 'Toca cada cuerda y el micro te escucha',
          kind: 'strings',
          tips: ['Pulsa cada cuerda con el pulgar o la púa, de la 6ª a la 1ª.', 'Deja que cada nota suene clara antes de pasar a la siguiente.'],
          xp: 25,
        },
      ],
    },
    {
      id: 'g2',
      title: 'Tus primeros acordes',
      subtitle: 'Mi menor, La menor y Mi mayor',
      color: '#2ee6a6',
      lessons: [
        {
          id: 'g2-em',
          title: 'Mi menor (Em)',
          subtitle: 'Solo dos dedos, todas las cuerdas',
          kind: 'chord',
          chord: 'Em',
          video: v('SZG11m_kuME', 'Guitarrista Paso a Paso', 'Acorde Mi menor'),
          tips: ['Dedo 2 en la 5ª cuerda, traste 2. Dedo 3 en la 4ª cuerda, traste 2.', 'Rasguea las 6 cuerdas.', 'Arquea los dedos para no apagar las cuerdas de al lado.'],
          xp: 30,
        },
        {
          id: 'g2-am',
          title: 'La menor (Am)',
          subtitle: 'El acorde más triste… y más usado',
          kind: 'chord',
          chord: 'Am',
          video: v('PU4oIdJ7V9Y', 'Camilo Marin', 'Acorde La menor'),
          tips: ['Dedo 1 en la 2ª cuerda, traste 1. Dedos 2 y 3 en las cuerdas 4ª y 3ª, traste 2.', 'No toques la 6ª cuerda: rasguea desde la 5ª.'],
          xp: 30,
        },
        {
          id: 'g2-changes',
          title: 'Cambio Em ↔ Am',
          subtitle: 'Un minuto de cambios',
          kind: 'changes',
          chords: ['Em', 'Am'],
          video: v('AwZOayNZ9WI', 'Andréy Músic', 'Ejercicios para cambiar rápido de acordes'),
          tips: ['Los dedos 2 y 3 mantienen la misma forma: solo bajan una cuerda.', 'Mueve todos los dedos a la vez, como un bloque.'],
          xp: 35,
        },
        {
          id: 'g2-e',
          title: 'Mi mayor (E)',
          subtitle: 'La forma de Am, una cuerda más arriba',
          kind: 'chord',
          chord: 'E',
          video: v('J10TGfcbmf4', 'Crea Tu Música', 'Mi mayor en guitarra'),
          tips: ['Es la misma forma que La menor desplazada hacia las cuerdas graves.', 'Rasguea las 6 cuerdas.'],
          xp: 30,
        },
        {
          id: 'g2-strum',
          title: 'Rasgueo hacia abajo',
          subtitle: 'Cuatro tiempos con el metrónomo',
          kind: 'strum',
          pattern: 'down4',
          chord: 'Em',
          video: v('2DQ5I464Wl4', 'Crea Tu Música', 'Rasgueo de guitarra para principiantes'),
          tips: ['Mueve la muñeca, no el brazo entero.', 'Un rasgueo en cada clic del metrónomo.'],
          xp: 35,
        },
        {
          id: 'g2-prog',
          title: 'Tu primera progresión',
          subtitle: 'Em · Am · E · Am',
          kind: 'progression',
          chords: ['Em', 'Am', 'E', 'Am'],
          tips: ['Cada acorde dura un compás de cuatro tiempos.', 'Anticipa el cambio en el último tiempo.'],
          xp: 40,
        },
      ],
    },
    {
      id: 'g3',
      title: 'Acordes esenciales',
      subtitle: 'Re, La, Sol y Do: miles de canciones',
      color: '#ffb547',
      lessons: [
        {
          id: 'g3-d',
          title: 'Re mayor (D)',
          subtitle: 'Un triángulo en las cuerdas agudas',
          kind: 'chord',
          chord: 'D',
          video: v('36MbySMTNCA', 'Norma Arregoitia', 'Acorde de Re en guitarra'),
          tips: ['Rasguea solo desde la 4ª cuerda (Re).', 'Dedos 1, 2 y 3 forman un triángulo.'],
          xp: 30,
        },
        {
          id: 'g3-a',
          title: 'La mayor (A)',
          subtitle: 'Tres dedos en el traste 2',
          kind: 'chord',
          chord: 'A',
          video: v('A75sLil4RAo', 'Crea Tu Música', 'Cómo tocar La mayor'),
          tips: ['Dedos 1, 2 y 3 en fila en el traste 2, cuerdas 4ª, 3ª y 2ª.', 'Rasguea desde la 5ª cuerda.'],
          xp: 30,
        },
        {
          id: 'g3-ad',
          title: 'Cambio A ↔ D',
          subtitle: 'Un minuto de cambios',
          kind: 'changes',
          chords: ['A', 'D'],
          tips: ['Fíjate en qué dedo se mueve menos y úsalo de guía.'],
          xp: 35,
        },
        {
          id: 'g3-g',
          title: 'Sol mayor (G)',
          subtitle: 'Abierto, brillante y poderoso',
          kind: 'chord',
          chord: 'G',
          video: v('R4YgHxJ30L8', 'Norma Arregoitia', 'Acorde de Sol en guitarra'),
          tips: ['Dedo 2 en la 6ª cuerda (traste 3), dedo 1 en la 5ª (traste 2), dedo 3 en la 1ª (traste 3).'],
          xp: 30,
        },
        {
          id: 'g3-c',
          title: 'Do mayor (C)',
          subtitle: 'La escalera de dedos',
          kind: 'chord',
          chord: 'C',
          video: v('EYvz6gCmv6c', 'Crea Tu Música', 'Cómo tocar Do mayor'),
          tips: ['Dedo 3 en la 5ª cuerda (traste 3), dedo 2 en la 4ª (traste 2), dedo 1 en la 2ª (traste 1).', 'No toques la 6ª cuerda.'],
          xp: 30,
        },
        {
          id: 'g3-gc',
          title: 'Cambio G ↔ C',
          subtitle: 'Un minuto de cambios',
          kind: 'changes',
          chords: ['G', 'C'],
          tips: ['Los dedos 2 y 3 bajan una cuerda a la vez.'],
          xp: 35,
        },
        {
          id: 'g3-pop',
          title: 'Ritmo pop',
          subtitle: 'Abajo, abajo-arriba, arriba-abajo-arriba',
          kind: 'strum',
          pattern: 'pop',
          chord: 'G',
          video: v('pOT6J48ijms', 'Karma Guitar', '3 ritmos de pop muy fáciles'),
          tips: ['La mano nunca se para: en los silencios pasa por encima sin tocar.'],
          xp: 40,
        },
        {
          id: 'g3-song',
          title: 'Tu primera canción',
          subtitle: 'Una canción de tu estilo con los acordes que ya sabes',
          kind: 'song',
          song: 'cumpleanos',
          pick: true,
          tips: ['Escucha antes la original para tener el ritmo en la cabeza.', 'Empieza al 75 % de velocidad: mejor un acorde a tiempo que uno perfecto tarde.'],
          xp: 50,
        },
      ],
    },
    {
      id: 'g4',
      title: 'Ritmo y repertorio',
      subtitle: 'Re menor, rasgueos y canciones',
      color: '#8b7bff',
      lessons: [
        {
          id: 'g4-dm',
          title: 'Re menor (Dm)',
          subtitle: 'Melancolía en tres dedos',
          kind: 'chord',
          chord: 'Dm',
          video: v('3xwep2fxZa8', 'Camilo Marin', 'Acorde Re menor'),
          tips: ['Rasguea desde la 4ª cuerda.', 'El dedo 1 va en la 1ª cuerda, traste 1.'],
          xp: 30,
        },
        {
          id: 'g4-rock',
          title: 'Rasgueos fáciles',
          subtitle: 'Rock sencillo con acentos',
          kind: 'strum',
          pattern: 'rock',
          chord: 'Am',
          video: v('l3YyTCqwIn0', 'Luis Alonzo', 'Aprende rasgueos de guitarra'),
          tips: ['Acentúa (más fuerte) los tiempos 2 y 4.'],
          xp: 40,
        },
        {
          id: 'g4-prog',
          title: 'Progresión I–V–vi–IV',
          subtitle: 'G · D · Em · C, la de mil éxitos',
          kind: 'progression',
          chords: ['G', 'D', 'Em', 'C'],
          tips: ['Esta progresión suena en cientos de canciones pop.'],
          xp: 45,
        },
        {
          id: 'g4-bamba',
          title: 'Canción para ti',
          subtitle: 'Repertorio con Re menor y el ritmo nuevo',
          kind: 'song',
          song: 'la-bamba',
          pick: true,
          tips: ['Prueba el rasgueo rock de esta unidad sobre la canción.', 'Si un acorde se te resiste, el modo simplificado lo cambia por uno fácil.'],
          xp: 50,
        },
      ],
    },
    {
      id: 'g5',
      title: 'La cejilla',
      subtitle: 'Fa y Si menor: el gran salto',
      color: '#5ab8ff',
      lessons: [
        {
          id: 'g5-f',
          title: 'Fa mayor (F)',
          subtitle: 'Trucos para la cejilla',
          kind: 'chord',
          chord: 'F',
          video: v('LQlNXVl09NU', 'Pablo Alcazar', 'Acorde de Fa con cejilla: 3 trucos'),
          tips: ['Gira un poco el dedo 1 para presionar con su lado más duro.', 'Empieza con el Fa fácil de 4 cuerdas y ve sumando cuerdas.'],
          xp: 40,
        },
        {
          id: 'g5-bm',
          title: 'Si menor (Bm)',
          subtitle: 'Cejilla en el traste 2',
          kind: 'chord',
          chord: 'Bm',
          video: v('Bc8DytIMtVU', 'Crea Tu Música', 'Cómo hacer cejilla + Si menor'),
          tips: ['Cejilla con el dedo 1 en el traste 2 desde la 5ª cuerda.', 'Dedos 3 y 4 en el traste 4, dedo 2 en el traste 3.'],
          xp: 40,
        },
        {
          id: 'g5-cf',
          title: 'Cambio C ↔ F',
          subtitle: 'Un minuto de cambios',
          kind: 'changes',
          chords: ['C', 'F'],
          tips: ['El dedo 1 se queda casi en el mismo sitio: solo se tumba.'],
          xp: 40,
        },
        {
          id: 'g5-peces',
          title: 'Canción para ti',
          subtitle: 'Ya con Fa y Si menor',
          kind: 'song',
          song: 'peces',
          pick: true,
          tips: ['Si la cejilla aún cuesta, toca solo las 4 cuerdas agudas del Fa.'],
          xp: 60,
        },
      ],
    },
    {
      id: 'g6',
      title: 'Tu repertorio',
      subtitle: 'Canciones de tu estilo con todo lo aprendido',
      color: '#ffb547',
      lessons: [
        { id: 'g6-s1', title: 'Canción para ti', subtitle: 'Elegida por tus gustos', kind: 'song', pick: true, tips: ['Mira la cejilla que te proponemos: hace la canción mucho más fácil.'], xp: 60 },
        { id: 'g6-s2', title: 'Canción para ti', subtitle: 'Elegida por tus gustos', kind: 'song', pick: true, tips: ['Toca con la original de fondo cuando ya te salga a velocidad normal.'], xp: 60 },
        { id: 'g6-s3', title: 'Canción para ti', subtitle: 'Elegida por tus gustos', kind: 'song', pick: true, tips: ['Cambia el rasgueo: prueba el de pop o el de rumba sobre la misma canción.'], xp: 60 },
        { id: 'g6-s4', title: 'Canción para ti', subtitle: 'Elegida por tus gustos', kind: 'song', pick: true, tips: ['Ya tienes repertorio: en Canciones hay muchas más de tu estilo.'], xp: 70 },
      ],
    },
  ],
  ukulele: [
    {
      id: 'u1',
      title: 'Primeros pasos',
      subtitle: 'Conoce tu ukelele y afínalo',
      color: '#ff6b57',
      lessons: [
        {
          id: 'u1-intro',
          title: 'Conoce tu ukelele',
          subtitle: 'Partes, postura y cuerdas G C E A',
          kind: 'intro',
          video: v('JtBq95-ccM8', 'UKELELEANDOOK', 'Clases de ukelele · Clase 1: primeros pasos'),
          tips: [
            'Las cuerdas, de arriba abajo al sujetarlo: Sol (G) · Do (C) · Mi (E) · La (A).',
            'La 4ª cuerda (Sol) es aguda: por eso el ukelele suena tan alegre (afinación re-entrante).',
            'Sujétalo contra el pecho con el antebrazo derecho; la mano izquierda solo guía el mástil.',
          ],
          xp: 20,
        },
        {
          id: 'u1-tune',
          title: 'Afina tu ukelele',
          subtitle: 'G C E A con el micrófono',
          kind: 'tune',
          video: v('7XyVJc5QtKI', 'Yami Safdie', 'Cómo afinar el ukelele'),
          tips: ['Las cuerdas nuevas de nylon se desafinan mucho los primeros días: es normal.', 'Afina subiendo hacia la nota.'],
          xp: 30,
        },
        {
          id: 'u1-strings',
          title: 'Cuerdas al aire',
          subtitle: 'Sol, Do, Mi, La',
          kind: 'strings',
          tips: ['Pulsa cada cuerda con el pulgar y deja que suene.'],
          xp: 25,
        },
      ],
    },
    {
      id: 'u2',
      title: 'Tus primeros acordes',
      subtitle: 'Do, La menor y Fa',
      color: '#2ee6a6',
      lessons: [
        {
          id: 'u2-c',
          title: 'Do mayor (C)',
          subtitle: 'Un solo dedo',
          kind: 'chord',
          chord: 'C',
          video: v('nCqrMsAVDho', 'Kunde Brand', 'Los 4 acordes básicos de ukelele'),
          tips: ['Dedo 3 en la 1ª cuerda (La), traste 3. ¡Listo!'],
          xp: 25,
        },
        {
          id: 'u2-am',
          title: 'La menor (Am)',
          subtitle: 'Otro acorde de un dedo',
          kind: 'chord',
          chord: 'Am',
          video: v('RAw0jXZMEdg', 'Club Ukelele Valencia', 'Acorde Am / La menor'),
          tips: ['Dedo 2 en la 4ª cuerda (Sol), traste 2.'],
          xp: 25,
        },
        {
          id: 'u2-cam',
          title: 'Cambio C ↔ Am',
          subtitle: 'Un minuto de cambios',
          kind: 'changes',
          chords: ['C', 'Am'],
          tips: ['Mueve un único dedo de una esquina a la otra.'],
          xp: 30,
        },
        {
          id: 'u2-f',
          title: 'Fa mayor (F)',
          subtitle: 'La forma de Am más un dedo',
          kind: 'chord',
          chord: 'F',
          video: v('S5vujerICRs', 'ChachiGuitar', 'Los 7 acordes para tocarlo todo en ukelele'),
          tips: ['Dedo 2 en la 4ª cuerda (traste 2) y dedo 1 en la 2ª cuerda (traste 1).'],
          xp: 30,
        },
        {
          id: 'u2-strum',
          title: 'Rasgueo básico',
          subtitle: 'Abajo y arriba con el índice',
          kind: 'strum',
          pattern: 'downup',
          chord: 'C',
          video: v('70Tnik7VMrY', 'Kunde Brand', 'Cómo tocar el rasgueo básico de ukelele'),
          tips: ['Rasguea con la uña del índice hacia abajo y la yema hacia arriba.', 'Hazlo sobre el final del mástil, no sobre la boca.'],
          xp: 35,
        },
      ],
    },
    {
      id: 'u3',
      title: 'Los cuatro mágicos',
      subtitle: 'C · G · Am · F y tus primeras canciones',
      color: '#ffb547',
      lessons: [
        {
          id: 'u3-g',
          title: 'Sol mayor (G)',
          subtitle: 'El triángulo',
          kind: 'chord',
          chord: 'G',
          video: v('MwAgFNv3hvI', 'Profe Nacho', 'Cómo hacer el acorde de Sol en el ukelele'),
          tips: ['Dedo 1 en la 3ª cuerda (traste 2), dedo 2 en la 1ª (traste 2), dedo 3 en la 2ª (traste 3).'],
          xp: 30,
        },
        {
          id: 'u3-g7',
          title: 'Sol séptima (G7)',
          subtitle: 'El acorde que pide volver a Do',
          kind: 'chord',
          chord: 'G7',
          video: v('7meBmUfdoBU', 'Profe Nacho', 'Cómo tocar Sol séptima en el ukelele'),
          tips: ['Es como un G invertido: triángulo hacia el otro lado.'],
          xp: 30,
        },
        {
          id: 'u3-cg',
          title: 'Cambio C ↔ G',
          subtitle: 'Un minuto de cambios',
          kind: 'changes',
          chords: ['C', 'G'],
          video: v('RK_sP_ddXRo', 'Liche UK', 'Cómo cambiar rápido entre acordes en ukelele'),
          tips: ['Prepara la forma de G en el aire antes de apoyar los dedos.'],
          xp: 35,
        },
        {
          id: 'u3-prog',
          title: 'Los cuatro mágicos',
          subtitle: 'C · G · Am · F',
          kind: 'progression',
          chords: ['C', 'G', 'Am', 'F'],
          tips: ['Con estos cuatro acordes puedes tocar cientos de canciones.'],
          xp: 45,
        },
        {
          id: 'u3-pop',
          title: 'Rasgueo isla',
          subtitle: 'El ritmo más ukelelero',
          kind: 'strum',
          pattern: 'pop',
          chord: 'F',
          tips: ['Abajo, abajo-arriba, (silencio) arriba-abajo-arriba.'],
          xp: 40,
        },
        {
          id: 'u3-estrellita',
          title: 'Tu primera canción',
          subtitle: 'Una canción de tu estilo con C · Am · F · G',
          kind: 'song',
          song: 'estrellita',
          pick: true,
          tips: ['Despacio y sin parar: mejor un acorde imperfecto a tiempo que uno perfecto tarde.'],
          xp: 50,
        },
      ],
    },
    {
      id: 'u4',
      title: 'Más color',
      subtitle: 'Mi menor, Re y La',
      color: '#8b7bff',
      lessons: [
        {
          id: 'u4-em',
          title: 'Mi menor (Em)',
          subtitle: 'Tres dedos en diagonal',
          kind: 'chord',
          chord: 'Em',
          video: v('rFJiLEeCfA4', 'Club Ukelele Valencia', 'Cómo tocar el acorde Em / Mi menor'),
          tips: ['Dedos 1, 2 y 3 en la 1ª, 2ª y 3ª cuerdas, trastes 2, 3 y 4.'],
          xp: 30,
        },
        {
          id: 'u4-d',
          title: 'Re mayor (D)',
          subtitle: 'Tres dedos en el traste 2',
          kind: 'chord',
          chord: 'D',
          video: v('81SkOR8HROY', 'Profe Nacho', 'Cómo hacer el acorde de Re en el ukelele'),
          tips: ['Dedos 1, 2 y 3 en fila en el traste 2, cuerdas 4ª, 3ª y 2ª.'],
          xp: 30,
        },
        {
          id: 'u4-a',
          title: 'La mayor (A)',
          subtitle: 'Brillante y fácil',
          kind: 'chord',
          chord: 'A',
          video: v('GOVn5AVbNTs', 'Liche UK', 'Los 7 acordes mayores del ukelele'),
          tips: ['Dedo 2 en la 4ª cuerda (traste 2), dedo 1 en la 3ª (traste 1).'],
          xp: 30,
        },
        {
          id: 'u4-aloha',
          title: 'Canción para ti',
          subtitle: 'Repertorio con Em, D y A',
          kind: 'song',
          song: 'aloha-oe',
          pick: true,
          tips: ['Toca suave al principio, con rasgueos lentos hacia abajo.'],
          xp: 60,
        },
      ],
    },
    {
      id: 'u5',
      title: 'Tu repertorio',
      subtitle: 'Canciones de tu estilo con todo lo aprendido',
      color: '#ffb547',
      lessons: [
        { id: 'u5-s1', title: 'Canción para ti', subtitle: 'Elegida por tus gustos', kind: 'song', pick: true, tips: ['Escucha antes la original para tener el ritmo en la cabeza.'], xp: 60 },
        { id: 'u5-s2', title: 'Canción para ti', subtitle: 'Elegida por tus gustos', kind: 'song', pick: true, tips: ['Prueba el rasgueo isla sobre esta canción.'], xp: 60 },
        { id: 'u5-s3', title: 'Canción para ti', subtitle: 'Elegida por tus gustos', kind: 'song', pick: true, tips: ['Cuando te salga a tiempo, toca con la original de fondo.'], xp: 60 },
        { id: 'u5-s4', title: 'Canción para ti', subtitle: 'Elegida por tus gustos', kind: 'song', pick: true, tips: ['Ya tienes repertorio: en Canciones hay muchas más de tu estilo.'], xp: 70 },
      ],
    },
  ],
};

export function allLessons(inst: InstrumentId): Lesson[] {
  return COURSES[inst].flatMap((u) => u.lessons);
}

export function findLesson(id: string): { lesson: Lesson; unit: Unit; inst: InstrumentId } | null {
  for (const inst of ['guitar', 'ukulele'] as InstrumentId[]) {
    for (const unit of COURSES[inst]) {
      const lesson = unit.lessons.find((l) => l.id === id);
      if (lesson) return { lesson, unit, inst };
    }
  }
  return null;
}

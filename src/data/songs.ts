// Built-in songbook: traditional and public-domain songs with full sheets, plus the
// catalog of well-known songs (chords only, from Chordonomicon) in ./catalog.ts.

import { CATALOG } from './catalog';
import type { TasteId } from './tastes';

export interface Song {
  id: string;
  title: string;
  artist: string;
  /** Display label of the style. */
  genre: string;
  /** Music tastes this song is a good pick for. */
  tastes: TasteId[];
  difficulty: 1 | 2 | 3;
  bpm: number;
  beats: number; // beats per bar
  pattern: string;
  sheet: string;
  colors: [string, string];
  query: string; // for YouTube / Spotify search
  /** Spotify track of the original recording (catalog songs). */
  spotifyId?: string;
  /** Where the chords come from, when they are not traditional. */
  source?: 'chordonomicon';
}

const TRADITIONAL: Song[] = [
  {
    id: 'arroz-con-leche',
    title: 'Arroz con leche',
    artist: 'Tradicional',
    genre: 'Infantil',
    tastes: ['infantil'],
    difficulty: 1,
    bpm: 96,
    beats: 4,
    pattern: 'down4',
    colors: ['#ffb547', '#ff6b57'],
    query: 'Arroz con leche canción infantil',
    sheet: `{Estrofa}
[C]Arroz con leche, me quiero ca[G7]sar
con una señorita de San Nico[C]lás
que sepa co[C]ser, que sepa bor[G7]dar
que sepa abrir la puerta para ir a ju[C]gar`,
  },
  {
    id: 'cumpleanos',
    title: 'Cumpleaños feliz',
    artist: 'Tradicional',
    genre: 'Infantil',
    tastes: ['infantil'],
    difficulty: 1,
    bpm: 100,
    beats: 3,
    pattern: 'waltz',
    colors: ['#ff4d7e', '#ffb547'],
    query: 'Cumpleaños feliz guitarra',
    sheet: `{Canción}
[G]Cumpleaños fe[D7]liz
te deseamos a [G]ti
cumpleaños [G7]queri[C]do
cumple[G]años fe[D7]liz [G]`,
  },
  {
    id: 'estrellita',
    title: 'Estrellita, ¿dónde estás?',
    artist: 'Tradicional',
    genre: 'Infantil',
    tastes: ['infantil'],
    difficulty: 1,
    bpm: 90,
    beats: 4,
    pattern: 'down4',
    colors: ['#5ab8ff', '#8b7bff'],
    query: 'Estrellita dónde estás canción',
    sheet: `{Estrofa}
[C]Estrellita, [F]¿dónde es[C]tás?
[F]Me pre[C]gunto [G7]qué se[C]rás
[C]En el [F]cielo [C]y en el [G7]mar
[C]Un dia[F]mante [C]de ver[G7]dad
[C]Estrellita, [F]¿dónde es[C]tás?
[F]Me pre[C]gunto [G7]qué se[C]rás`,
  },
  {
    id: 'cucaracha',
    title: 'La cucaracha',
    artist: 'Tradicional mexicana',
    genre: 'Latina',
    tastes: ['latino', 'infantil'],
    difficulty: 1,
    bpm: 112,
    beats: 4,
    pattern: 'downup',
    colors: ['#ff8a4c', '#ffcf5c'],
    query: 'La cucaracha canción tradicional',
    sheet: `{Estribillo}
La cu[C]caracha, la cucaracha, ya no [G7]puede caminar
porque no tiene, porque le falta, una pata de a[C]trás
La cu[C]caracha, la cucaracha, ya no [G7]puede caminar
porque no tiene, porque le falta, una pata de a[C]trás`,
  },
  {
    id: 'la-bamba',
    title: 'La Bamba',
    artist: 'Tradicional (son jarocho)',
    genre: 'Latina',
    tastes: ['latino', 'infantil'],
    difficulty: 2,
    bpm: 140,
    beats: 4,
    pattern: 'rumba',
    colors: ['#ff6b57', '#ff4d7e'],
    query: 'La Bamba son jarocho tradicional',
    sheet: `{Estrofa}
[C]Para bai[F]lar la [G]bamba
[C]Para bai[F]lar la [G]bamba se nece[C]sita una [F]poca de [G]gracia
[C]Una poca de [F]gracia pa' [G]mí, pa' ti
y a[C]rriba y a[F]rriba [G]
[C]Y arriba y a[F]rriba, por [G]ti seré
por [C]ti se[F]ré, por [G]ti seré

{Estribillo}
[C]Yo no soy ma[F]rine[G]ro
[C]Yo no soy ma[F]rinero, soy ca[G]pitán
soy capi[C]tán, soy capi[F]tán [G]
[C]Bamba, [F]bamba [G]
[C]Bamba, [F]bamba [G]`,
  },
  {
    id: 'cielito-lindo',
    title: 'Cielito lindo',
    artist: 'Quirino Mendoza y Cortés (1882)',
    genre: 'Latina',
    tastes: ['latino', 'infantil'],
    difficulty: 2,
    bpm: 132,
    beats: 3,
    pattern: 'waltz',
    colors: ['#2ee6a6', '#5ab8ff'],
    query: 'Cielito lindo mariachi',
    sheet: `{Estrofa}
De la [C]Sierra Morena, cie[G7]lito lindo, vienen bajando
un par de ojitos negros, cie[C]lito lindo, de contrabando

{Estribillo}
[C7]Ay, ay, ay, [F]ay
[G7]canta y no [C]llores
porque cantando se a[G7]legran, cielito lindo, los cora[C]zones`,
  },
  {
    id: 'de-colores',
    title: 'De colores',
    artist: 'Tradicional',
    genre: 'Latina',
    tastes: ['latino', 'infantil'],
    difficulty: 2,
    bpm: 104,
    beats: 3,
    pattern: 'waltz',
    colors: ['#ffcf5c', '#2ee6a6'],
    query: 'De colores canción tradicional',
    sheet: `{Estrofa}
De co[C]lores, de colores se visten los campos en la prima[G7]vera
de colores, de colores son los pajaritos que vienen de a[C]fuera
de co[C7]lores, de colores es el arco [F]iris que vemos lu[C]cir
y por [G7]eso los grandes amores de muchos co[C]lores me gustan a [G7]mí
y por eso los grandes amores de muchos co[C]lores me gustan a mí`,
  },
  {
    id: 'peces',
    title: 'Los peces en el río',
    artist: 'Villancico tradicional',
    genre: 'Navidad',
    tastes: ['infantil'],
    difficulty: 2,
    bpm: 120,
    beats: 4,
    pattern: 'rumba',
    colors: ['#5ab8ff', '#2ee6a6'],
    query: 'Los peces en el río villancico',
    sheet: `{Estrofa}
La [Am]Virgen se está peinando [E]entre cortina y cor[Am]tina
los cabellos son de oro [E]y el peine de plata [Am]fina

{Estribillo}
[G]Pero mira cómo [F]beben los peces en el [E]río
[G]pero mira cómo [F]beben por ver a Dios na[E]cido
[Am]Beben y beben y [G]vuelven a beber
[F]los peces en el río por [E]ver a Dios na[Am]cer`,
  },
  {
    id: 'campana',
    title: 'Campana sobre campana',
    artist: 'Villancico tradicional andaluz',
    genre: 'Navidad',
    tastes: ['infantil'],
    difficulty: 1,
    bpm: 112,
    beats: 4,
    pattern: 'downup',
    colors: ['#ffcf5c', '#ff6b57'],
    query: 'Campana sobre campana villancico',
    sheet: `{Estrofa}
[G]Campana sobre campana, y sobre cam[D7]pana una
a[D7]sómate a la ventana, verás al [G]Niño en la cuna

{Estribillo}
Be[G]lén, campanas de Be[C]lén
que los [G]ángeles tocan
¿qué [D7]nuevas me tra[G]éis?`,
  },
  {
    id: 'noche-de-paz',
    title: 'Noche de paz',
    artist: 'F. X. Gruber · letra en español de F. Fliedner',
    genre: 'Navidad',
    tastes: ['infantil'],
    difficulty: 2,
    bpm: 84,
    beats: 3,
    pattern: 'waltz',
    colors: ['#8b7bff', '#5ab8ff'],
    query: 'Noche de paz villancico',
    sheet: `{Estrofa}
[C]Noche de paz, noche de amor
[G7]todo duerme en derre[C]dor
[F]entre los astros que es[C]parcen su luz
[F]bella anunciando al ni[C]ñito Jesús
[G7]brilla la estrella de [C]paz [C7]
[C]brilla la [G7]estrella de [C]paz`,
  },
  {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    artist: 'James Lord Pierpont (1857)',
    genre: 'Navidad',
    tastes: ['infantil'],
    difficulty: 2,
    bpm: 120,
    beats: 4,
    pattern: 'downup',
    colors: ['#ff4d7e', '#2ee6a6'],
    query: 'Jingle Bells acoustic',
    sheet: `{Verse}
[G]Dashing through the snow, in a one-horse open [C]sleigh
O'er the fields we [D7]go, laughing all the [G]way
Bells on bobtail ring, making spirits [C]bright
What fun it is to [D7]ride and sing a sleighing song to[G]night

{Chorus}
[G]Jingle bells, jingle bells, jingle all the way
[C]Oh what fun it [G]is to ride in a [A7]one-horse open [D7]sleigh, hey!
[G]Jingle bells, jingle bells, jingle all the way
[C]Oh what fun it [G]is to ride in a [D7]one-horse open [G]sleigh`,
  },
  {
    id: 'aloha-oe',
    title: 'Aloha ʻOe',
    artist: 'Liliʻuokalani (1878)',
    genre: 'Hawaiana',
    tastes: ['folk', 'infantil'],
    difficulty: 2,
    bpm: 80,
    beats: 4,
    pattern: 'pop',
    colors: ['#2ee6a6', '#ffb547'],
    query: 'Aloha Oe ukulele',
    sheet: `{Hui (estribillo)}
[C]Aloha ʻoe, [F]aloha ʻ[C]oe
E ke onaona noho i ka [G7]lipo
[C]One fond em[C7]brace, a [F]hoʻi aʻe [Dm]au
[C]Until we [G7]meet a[C]gain`,
  },
  {
    id: 'kumbaya',
    title: 'Kumbaya',
    artist: 'Espiritual tradicional',
    genre: 'Gospel',
    tastes: ['folk', 'infantil'],
    difficulty: 1,
    bpm: 76,
    beats: 3,
    pattern: 'waltz',
    colors: ['#ffb547', '#8b7bff'],
    query: 'Kumbaya traditional',
    sheet: `{Verse}
[C]Kumbaya, my Lord, [F]kumba[C]ya
Kumbaya, my Lord, [G7]kumbaya
[C]Kumbaya, my Lord, [F]kumba[C]ya
Oh [F]Lord, [C]kum[G7]ba[C]ya

{Verse}
[C]Someone's singing, Lord, [F]kumba[C]ya
Someone's singing, Lord, [G7]kumbaya
[C]Someone's singing, Lord, [F]kumba[C]ya
Oh [F]Lord, [C]kum[G7]ba[C]ya`,
  },
  {
    id: 'amazing-grace',
    title: 'Amazing Grace',
    artist: 'John Newton (1779)',
    genre: 'Gospel',
    tastes: ['folk', 'infantil'],
    difficulty: 2,
    bpm: 80,
    beats: 3,
    pattern: 'waltz',
    colors: ['#5ab8ff', '#ffcf5c'],
    query: 'Amazing Grace acoustic guitar',
    sheet: `{Verse 1}
A[G]mazing grace, how [C]sweet the [G]sound
that saved a wretch like [D]me [D7]
I [G]once was lost, but [C]now am [G]found
was [Em]blind, but [D7]now I [G]see

{Verse 2}
'Twas [G]grace that taught my [C]heart to [G]fear
and grace my fears re[D]lieved [D7]
How [G]precious did that [C]grace ap[G]pear
the [Em]hour I [D7]first be[G]lieved`,
  },
  {
    id: 'saints',
    title: 'When the Saints Go Marching In',
    artist: 'Espiritual tradicional',
    genre: 'Gospel',
    tastes: ['folk', 'infantil'],
    difficulty: 1,
    bpm: 120,
    beats: 4,
    pattern: 'downup',
    colors: ['#ffcf5c', '#ff8a4c'],
    query: 'When the Saints Go Marching In',
    sheet: `{Chorus}
Oh when the [C]saints go marching in
oh when the saints go marching [G7]in
oh Lord I [C]want to be [C7]in that [F]number
when the [C]saints go [G7]marching [C]in`,
  },
  {
    id: 'susanna',
    title: 'Oh! Susanna',
    artist: 'Stephen Foster (1848)',
    genre: 'Folk',
    tastes: ['folk', 'infantil'],
    difficulty: 1,
    bpm: 120,
    beats: 4,
    pattern: 'folk',
    colors: ['#ff8a4c', '#2ee6a6'],
    query: 'Oh Susanna Stephen Foster',
    sheet: `{Verse}
I [C]came from Alabama with my [G7]banjo on my knee
I'm [C]going to Louisiana, my [G7]true love for to [C]see

{Chorus}
[F]Oh, Su[C]sanna, oh don't you [G7]cry for me
for I [C]come from Alabama with my [G7]banjo on my [C]knee`,
  },
  {
    id: 'clementine',
    title: 'Oh My Darling, Clementine',
    artist: 'Tradicional americana',
    genre: 'Folk',
    tastes: ['folk', 'infantil'],
    difficulty: 1,
    bpm: 110,
    beats: 3,
    pattern: 'waltz',
    colors: ['#2ee6a6', '#8b7bff'],
    query: 'Oh My Darling Clementine',
    sheet: `{Verse}
In a [C]cavern, in a canyon, excavating for a [G7]mine
dwelt a [C]miner, forty-niner, and his [G7]daughter Clemen[C]tine

{Chorus}
Oh my [C]darling, oh my darling, oh my darling Clemen[G7]tine
you are [C]lost and gone forever, dreadful [G7]sorry, Clemen[C]tine`,
  },
  {
    id: 'red-river',
    title: 'Red River Valley',
    artist: 'Tradicional americana',
    genre: 'Folk',
    tastes: ['folk', 'infantil'],
    difficulty: 2,
    bpm: 96,
    beats: 4,
    pattern: 'folk',
    colors: ['#ff6b57', '#ffb547'],
    query: 'Red River Valley folk song',
    sheet: `{Verse}
From this [G]valley they say you are going
we will miss your bright eyes and sweet [D7]smile
for they [G]say you are taking the [C]sunshine
that has [D7]brightened our pathway a [G]while

{Chorus}
Come and [G]sit by my side if you love me
do not hasten to bid me a[D7]dieu
but re[G]member the Red River [C]Valley
and the [D7]cowboy who loved you so [G]true`,
  },
  {
    id: 'scarborough',
    title: 'Scarborough Fair',
    artist: 'Balada tradicional inglesa',
    genre: 'Folk',
    tastes: ['folk', 'infantil'],
    difficulty: 3,
    bpm: 100,
    beats: 3,
    pattern: 'waltz',
    colors: ['#8b7bff', '#2ee6a6'],
    query: 'Scarborough Fair traditional ballad',
    sheet: `{Verse}
[Am]Are you going to [G]Scarborough [Am]Fair?
[C]Parsley, [Am]sage, rose[D]mary and [Am]thyme
Re[Am]member [C]me to one who lives [G]there
[Am]She once was a [G]true love of [Am]mine`,
  },
  {
    id: 'greensleeves',
    title: 'Greensleeves',
    artist: 'Tradicional inglesa (s. XVI)',
    genre: 'Clásica',
    tastes: ['clasicos', 'folk'],
    difficulty: 3,
    bpm: 96,
    beats: 3,
    pattern: 'waltz',
    colors: ['#2ee6a6', '#5ab8ff'],
    query: 'Greensleeves guitar',
    sheet: `{Verse}
A[Am]las, my [G]love, you [F]do me [E]wrong
to [Am]cast me [G]off dis[E]courteous[E7]ly
for [Am]I have [G]loved you [F]well and [E]long
de[Am]lighting [E]in your [Am]company

{Chorus}
[C]Greensleeves was [G]all my [F]joy [E]
[C]Greensleeves was [G]my de[E]light
[C]Greensleeves was my [G]heart of [F]gold [E]
and [Am]who but my [E]lady [Am]Greensleeves`,
  },
  {
    id: 'rising-sun',
    title: 'House of the Rising Sun',
    artist: 'Folk tradicional americano',
    genre: 'Folk',
    tastes: ['folk', 'clasicos', 'rock'],
    difficulty: 3,
    bpm: 112,
    beats: 3,
    pattern: 'waltz',
    colors: ['#ff4d7e', '#8b7bff'],
    query: 'House of the Rising Sun traditional',
    sheet: `{Verse}
There [Am]is a [C]house in [D]New Or[F]leans
they [Am]call the [C]Rising [E]Sun [E7]
and it's [Am]been the [C]ruin of [D]many a poor [F]boy
and [Am]God, I [E]know I'm [Am]one [E]`,
  },
];

export const SONGS: Song[] = [...CATALOG, ...TRADITIONAL];

export const songById = (id: string) => SONGS.find((s) => s.id === id);

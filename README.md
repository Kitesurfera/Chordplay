# Chordplay 🎸

App web para aprender **guitarra y ukelele**: lecciones con vídeo, retos que te escuchan por el micrófono, afinador en tiempo real y tus canciones favoritas de **Spotify** o **YouTube** con los acordes sincronizados.

Funciona en el navegador del móvil y se puede instalar como app (PWA). No necesita servidor ni cuenta: el progreso se guarda en el dispositivo.

## Qué incluye

**Aprender**
- Dos cursos (guitarra y ukelele) con un camino de lecciones por unidades. Cada lección combina un vídeo de YouTube, una explicación con diagrama y una práctica.
- Las prácticas escuchan por el micrófono. Comprueban el acorde cuerda a cuerda, los cambios de acorde, el rasgueo con metrónomo y las progresiones.
- Todo funciona también sin micrófono: siempre hay un botón para marcar el ejercicio a mano.

**Gamificación**
- XP y niveles (de *Novato* a *Leyenda*).
- Racha de días, meta diaria en minutos, estrellas por lección y 18 logros.
- Confeti en cada éxito.

**Afinador**
- Afinador en tiempo real con el micrófono, con detección de tono YIN.
- Modos automático, cromático y cuerda a cuerda.
- Afinaciones alternativas: Drop D, DADGAD, Open G… y para ukelele low G, barítono…
- La4 ajustable entre 430 y 450 Hz.
- Tonos de referencia sintetizados.

**Canciones**
- Cancionero de 21 canciones de dominio público o tradicionales.
- *Smart scroll* con acompañamiento y metrónomo, o el modo *Sigue mi ritmo*, que avanza cuando el micro reconoce el acorde.
- Opciones de cada canción: simplificar, transponer y cejilla (con sugerencia automática cuando evita acordes con cejilla).

**Tu música (Spotify / YouTube)**
- Pega un enlace de YouTube o Spotify, o conecta tu cuenta de Spotify para ver tus favoritas.
- Mientras suena, la app **detecta los acordes con el micrófono** y los coloca en una línea de tiempo sincronizada. También puedes añadirlos a mano o pegar una hoja de acordes de cualquier web.
- Puedes ralentizar los vídeos de YouTube (0,5× y 0,75×).

**Práctica**
- Biblioteca de acordes con todas las posiciones, notas e intervalos.
- Juegos:
  - Toca lo que ves
  - Toca de memoria
  - ¿Qué acorde es?
  - Construye el acorde
  - Entrenador de oído
- Cambios en un minuto y entrenador de rasgueo.
- Metrónomo con marcar tempo, subdivisiones y entrenador de velocidad.

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5173 (también accesible desde el móvil en la red local)
npm run build      # comprueba tipos y genera dist/
```

El micrófono solo funciona en `https://` o en `localhost`. Para probar en el móvil, usa la versión publicada o un túnel HTTPS.

## Publicación

La app está publicada en **Vercel**, conectado a este repositorio. Cada push a la rama de producción (la principal del repositorio) publica una versión nueva, y cada push a otra rama genera una vista previa.

Vercel detecta Vite solo: el build es `npm run build` y la salida, `dist`. No hacen falta variables de entorno ni reglas de rutas, porque la app navega con `#/`.

## Conectar Spotify (opcional)

Para **pegar enlaces** de Spotify no hace falta nada. Para ver tus canciones más escuchadas, tus «Me gusta» y buscar:

1. Entra en <https://developer.spotify.com/dashboard> y crea una app («Create app»). Marca **Web API** y acepta los términos. Spotify exige que la cuenta que crea la app sea **Premium**; las cuentas que se conectan pueden ser gratuitas.
2. En **Redirect URIs**, añade la dirección exacta de producción de Chordplay en Vercel. La propia app te la muestra con un botón para copiarla. Las URLs de vista previa cambian en cada despliegue, así que el inicio de sesión solo funciona en la de producción.
3. En **User Management**, añade el nombre y el correo de cada cuenta de Spotify que vaya a conectarse, también la tuya. En el plan Personal caben **5 cuentas** como máximo.
4. Copia el **Client ID** en Chordplay → *Añadir canción → Spotify → Configurar conexión*.

El inicio de sesión usa OAuth con PKCE directamente desde el navegador, sin servidor y sin secretos. La sesión dura 6 meses; después la app pide volver a conectar. Sin sesión de Spotify en el navegador, el reproductor integrado solo da avances de 30 segundos.

## Notas

- **Contenido**: las canciones incluidas son de dominio público o tradicionales. Los vídeos de las lecciones son de sus autores en YouTube y se cargan desde `youtube-nocookie.com` solo al tocarlos.
- **Privacidad**: el audio del micrófono se analiza en el dispositivo y nunca se envía a ningún sitio.
- **Tecnología**: React 19, TypeScript, Vite, Zustand, Web Audio API.
  - Detección de tono con YIN.
  - Reconocimiento de acordes con cromagrama y plantillas armónicas.
  - Síntesis de cuerda pulsada con Karplus-Strong.

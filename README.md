# Chordplay 🎸

App web para aprender **guitarra y ukelele**: lecciones con vídeo, retos que te escuchan por el micrófono, afinador en tiempo real y tus canciones favoritas de **Spotify** o **YouTube** con los acordes sincronizados.

Funciona en el navegador del móvil y se puede instalar como app (PWA). No necesita servidor ni cuenta: el progreso se guarda en el dispositivo.

## Qué incluye

**Aprender**
- Dos cursos (guitarra y ukelele) con un camino de lecciones por unidades. Cada lección combina un vídeo de YouTube, una explicación con diagrama y una práctica.
- **Ruta según tus gustos**: al empezar, la app pregunta qué música te gusta (pop, latino, pop español, rock, rock en español, rumba, cantautores, folk e indie, clásicos, infantil). Las lecciones de canción eligen, para cada alumno, la canción de sus estilos que mejor encaja con los acordes que ya ha aprendido, con la cejilla que la hace más fácil. Se puede cambiar por otra antes de tocarla, y los gustos se cambian en *Perfil*.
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
- Cancionero de unas 200 canciones: 177 éxitos conocidos (solo acordes, por secciones, con la original para escuchar en Spotify) y 21 canciones tradicionales con letra.
- Filtros por estilo y una lista *Para ti*, con primero las que ya puedes tocar.
- *Smart scroll* con acompañamiento y metrónomo, o el modo *Sigue mi ritmo*, que avanza cuando el micro reconoce el acorde.
- Opciones de cada canción: simplificar, transponer y cejilla (con sugerencia automática cuando evita acordes con cejilla).

**Tu música (Spotify / YouTube)**
- Busca la canción dentro de la app (YouTube y Spotify) o pega un enlace de YouTube, YouTube Music o Spotify.
- Los vídeos de YouTube suenan enteros en la app. Con Spotify Premium, la canción de Spotify también suena entera dentro de la app.
- Al elegir una canción, la app **busca sus acordes en internet en segundo plano** (por su ID de Spotify; los vídeos de YouTube se emparejan con Spotify si lo tienes conectado). Si los encuentra, rellena la hoja de acordes por secciones, sin letra.
- Mientras suena, la app **detecta los acordes con el micrófono** (beta) y los coloca en una línea de tiempo sincronizada. Funciona bien con una guitarra o un ukelele solos; con voz, batería y otros instrumentos falla a menudo, por eso la ruta de aprendizaje usa canciones preestablecidas. Si conoce los acordes de la canción, escucha solo esos y en el orden en que suelen sonar (*escucha guiada*), y avisa si la grabación está en otro tono (cejilla). También puedes añadirlos a mano o pegar una hoja de acordes de cualquier web.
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

Vercel detecta Vite solo: el build es `npm run build` y la salida, `dist`. La carpeta `api/` contiene la función del buscador de YouTube, que Vercel publica automáticamente.

### Variables de entorno (Vercel → Settings → Environment Variables)

| Variable | Para qué | ¿Pública? |
| --- | --- | --- |
| `YOUTUBE_API_KEY` | Buscar vídeos de YouTube dentro de la app | No: solo la usa la función del servidor |
| `VITE_SPOTIFY_CLIENT_ID` | Conectar Spotify con un solo toque | Sí: un Client ID no es secreto |

Después de añadir o cambiar una variable, vuelve a desplegar (**Deployments → ⋯ → Redeploy**) para que se aplique. Sin estas variables la app sigue funcionando: en lugar de buscar dentro de la app, ofrece abrir YouTube y pegar el enlace, y cada persona puede poner su propio Client ID de Spotify.

**Clave de YouTube (gratis):**

1. En <https://console.cloud.google.com/> crea un proyecto.
2. En **APIs y servicios → Biblioteca**, activa **YouTube Data API v3**.
3. En **APIs y servicios → Credenciales → Crear credenciales → Clave de API**, crea la clave. En sus restricciones, limítala a **YouTube Data API v3**.
4. Guárdala en Vercel como `YOUTUBE_API_KEY`.

El cupo gratuito da para unas 100 búsquedas distintas al día. Las búsquedas repetidas se guardan en la caché de Vercel durante un día y no gastan cupo.

## Conectar Spotify (opcional)

Para **pegar enlaces** de Spotify no hace falta nada. Para buscar en Spotify, ver tus favoritas y, con **Premium**, escuchar la canción completa dentro de Chordplay:

1. Entra en <https://developer.spotify.com/dashboard> y crea una app («Create app»): ponle un nombre y una descripción y acepta los términos. Si el formulario pregunta qué APIs vas a usar, marca **Web API** y **Web Playback SDK**; si no lo pregunta, no hace falta nada más. Spotify exige que la cuenta que crea la app sea **Premium**.
2. En **Redirect URIs**, añade la dirección exacta de producción de Chordplay en Vercel, con la barra final (por ejemplo `https://tu-proyecto.vercel.app/`). Las URLs de vista previa cambian en cada despliegue, así que el inicio de sesión solo funciona en la de producción.
3. En **User Management**, añade el nombre y el correo de cada cuenta de Spotify que vaya a conectarse, también la tuya. En el plan Personal caben **5 cuentas** como máximo.
4. Guarda el **Client ID** en Vercel como `VITE_SPOTIFY_CLIENT_ID` y vuelve a desplegar. Desde ese momento, en la app basta con tocar **Conectar con Spotify**.

Con una cuenta **Premium**, Chordplay aparece como un dispositivo de Spotify y la canción suena completa dentro de la app. Con una cuenta gratuita, o en un navegador que no lo permita, se usa el reproductor de vista previa: suenan 30 segundos si el navegador no tiene abierta la sesión de Spotify.

El inicio de sesión usa OAuth con PKCE directamente desde el navegador, sin servidor y sin secretos. La sesión dura 6 meses; después la app pide volver a conectar.

## Notas

- **Contenido**: las canciones con letra son de dominio público o tradicionales. Las del catálogo (`src/data/catalog.ts`) solo guardan acordes y nombres de sección, sin letra; se generan con `python3 scripts/build_catalog.py` a partir de la lista `scripts/catalog-songs.json` (título, artista, estilos, ID de Spotify y tempo). El script descarga los acordes de Chordonomicon, quita las secciones repetidas y acorta los bucles largos. Los acordes los transcribe la comunidad: pueden estar pensados con cejilla o variar algo respecto a la grabación, y el tempo es aproximado. Los vídeos de las lecciones son de sus autores en YouTube y se cargan desde `youtube-nocookie.com` solo al tocarlos.
- **Acordes de internet**: vienen de [Chordonomicon](https://huggingface.co/datasets/ailsntua/Chordonomicon) (unas 680.000 progresiones con secciones e ID de Spotify, licencia CC BY-NC 4.0), consultado a través de la API pública de Hugging Face. Solo contiene acordes, no letras, así que no se copia contenido con derechos de autor. La licencia no permite uso comercial: si Chordplay pasa a ser de pago, habría que cambiar de fuente. No se usan webs de acordes como Ultimate Guitar o Cifra Club porque sus condiciones prohíben extraer datos y sus hojas incluyen letras.
- **Privacidad**: el audio del micrófono se analiza en el dispositivo y nunca se envía a ningún sitio.
- **Tecnología**: React 19, TypeScript, Vite, Zustand, Web Audio API.
  - Detección de tono con YIN.
  - Reconocimiento de acordes con cromagrama y plantillas armónicas.
  - En el Estudio, un modelo oculto de Márkov que sigue la afinación de la grabación, usa la nota del bajo, estima la tonalidad y, si conoce la canción, sus acordes y transiciones.
  - Síntesis de cuerda pulsada con Karplus-Strong.

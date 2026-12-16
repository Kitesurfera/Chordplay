import { useEffect, type ReactElement } from 'react';
import { go, useRoute } from './lib/router';
import { toast, useApp } from './lib/store';
import { setMuted, unlockAudio } from './lib/audio';
import { handleSpotifyRedirect } from './lib/spotify';
import { Icon, type IconName } from './components/Icon';
import { Overlays } from './components/Overlays';
import { Onboarding } from './screens/Onboarding';
import { LearnScreen } from './screens/Learn';
import { LessonScreen } from './screens/Lesson';
import { SongsScreen } from './screens/Songs';
import { SongScreen } from './screens/SongView';
import { StudioScreen } from './screens/Studio';
import { TunerScreen } from './screens/Tuner';
import { ToolsScreen } from './screens/Tools';
import { ToolScreen } from './screens/tools';
import { ProfileScreen } from './screens/Profile';

const TABS: { path: string; label: string; icon: IconName; center?: boolean }[] = [
  { path: '/learn', label: 'Aprender', icon: 'learn' },
  { path: '/songs', label: 'Canciones', icon: 'music' },
  { path: '/tuner', label: 'Afinar', icon: 'tuner', center: true },
  { path: '/tools', label: 'Práctica', icon: 'tools' },
  { path: '/profile', label: 'Perfil', icon: 'user' },
];

function BottomNav({ path }: { path: string }) {
  return (
    <nav className="nav" aria-label="Navegación principal">
      {TABS.map((t) => {
        const on = path.startsWith(t.path) || (t.path === '/songs' && path.startsWith('/song')) || (t.path === '/tools' && path.startsWith('/tool'));
        return (
          <button key={t.path} className={(on ? 'on ' : '') + (t.center ? 'center-btn' : '')} onClick={() => go(t.path, true)} aria-current={on ? 'page' : undefined}>
            {t.center ? (
              <span className="bubble">
                <Icon name={t.icon} size={26} />
              </span>
            ) : (
              <Icon name={t.icon} size={24} />
            )}
            <span>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function App() {
  const onboarded = useApp((s) => s.onboarded);
  const sound = useApp((s) => s.sound);
  const { parts, path, query } = useRoute();

  useEffect(() => setMuted(!sound), [sound]);

  // iOS only lets audio start inside a user gesture: unlock on the first tap.
  useEffect(() => {
    const unlock = () => void unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    handleSpotifyRedirect().then((r) => {
      if (!r) return;
      if (r.ok) toast('Spotify conectado. ¡Elige una canción!');
      else if (r.error) toast(r.error);
      go(r.hash.replace(/^#/, '') || '/songs', true);
    });
  }, []);

  if (!onboarded) {
    return (
      <div className="app">
        <Onboarding />
        <Overlays />
      </div>
    );
  }

  const [section, id] = parts;
  let screen: ReactElement;
  let showNav = true;
  switch (section) {
    case 'lesson':
      screen = <LessonScreen id={id} />;
      showNav = false;
      break;
    case 'songs':
      screen = <SongsScreen />;
      break;
    case 'song':
      screen = <SongScreen id={id} />;
      showNav = false;
      break;
    case 'studio':
      screen = <StudioScreen id={id} />;
      showNav = false;
      break;
    case 'tuner':
      screen = <TunerScreen />;
      break;
    case 'tools':
      screen = <ToolsScreen />;
      break;
    case 'tool':
      screen = <ToolScreen id={id} />;
      showNav = false;
      break;
    case 'profile':
      screen = <ProfileScreen />;
      break;
    default:
      screen = <LearnScreen />;
  }

  return (
    <div className="app">
      <main key={path + '?' + query.toString()}>{screen}</main>
      {showNav && <BottomNav path={path} />}
      <Overlays />
    </div>
  );
}

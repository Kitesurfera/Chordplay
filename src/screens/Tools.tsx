import { Icon, type IconName } from '../components/Icon';
import { Stars } from '../components/ui';
import { go } from '../lib/router';
import { useApp } from '../lib/store';

interface ToolDef {
  id: string;
  title: string;
  desc: string;
  icon: IconName;
  color: string;
  art: 'board' | 'diagram' | 'ear' | 'see' | 'memory' | 'metro' | 'rhythm' | 'bolt' | 'build';
}

const CHORD_TOOLS: ToolDef[] = [
  { id: 'library', title: 'Biblioteca de acordes', desc: 'Todos los acordes, con sonido y posiciones', icon: 'chord', color: '#8b7bff', art: 'board' },
  { id: 'see', title: 'Toca los acordes que ves', desc: 'Practica con diagramas: el micro te corrige', icon: 'eye', color: '#ff6b57', art: 'see' },
  { id: 'memory', title: 'Toca de memoria', desc: 'Solo el nombre: demuestra lo que sabes', icon: 'brain', color: '#ffb547', art: 'memory' },
  { id: 'quiz', title: 'Diagramas', desc: '¿Qué acorde es? Lee diagramas a toda velocidad', icon: 'target', color: '#2ee6a6', art: 'diagram' },
  { id: 'build', title: 'Construye el acorde', desc: 'Coloca los dedos en el mástil', icon: 'hand', color: '#5ab8ff', art: 'build' },
  { id: 'ear', title: 'Entrenador de oído', desc: 'Reconoce acordes solo escuchando', icon: 'ear', color: '#ff4d7e', art: 'ear' },
];

const RHYTHM_TOOLS: ToolDef[] = [
  { id: 'changes', title: 'Cambios en un minuto', desc: 'Cuenta cambios limpios entre dos acordes', icon: 'bolt', color: '#ffb547', art: 'bolt' },
  { id: 'rhythm', title: 'Entrenador de rasgueo', desc: 'Patrones con precisión medida por el micro', icon: 'hand', color: '#2ee6a6', art: 'rhythm' },
  { id: 'metronome', title: 'Metrónomo', desc: 'Tempo, compás, subdivisión y entrenador de velocidad', icon: 'metronome', color: '#5ab8ff', art: 'metro' },
];

function Art({ kind, color }: { kind: ToolDef['art']; color: string }) {
  return (
    <svg viewBox="0 0 120 90" width="120" height="90" style={{ position: 'absolute', right: -6, top: 0, bottom: 0, margin: 'auto', opacity: 0.9 }} aria-hidden="true">
      <defs>
        <linearGradient id={'fade' + kind} x1="0" x2="1">
          <stop offset="0" stopColor="#1f1b37" stopOpacity="1" />
          <stop offset="0.35" stopColor="#1f1b37" stopOpacity="0" />
        </linearGradient>
      </defs>
      {(kind === 'board' || kind === 'diagram' || kind === 'see' || kind === 'build') && (
        <g transform="rotate(-28 70 45)">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <line key={i} x1={40 + i * 10} y1="-10" x2={40 + i * 10} y2="110" stroke="#fff" strokeOpacity=".7" strokeWidth="1.2" />
          ))}
          {[10, 35, 60, 85].map((y) => (
            <line key={y} x1="35" y1={y} x2="95" y2={y} stroke="#fff" strokeOpacity=".3" />
          ))}
          <circle cx="50" cy="22" r="5" fill={kind === 'board' ? '#fff' : color} />
          <circle cx="70" cy="47" r="5" fill="#fff" />
          <circle cx="80" cy="47" r="5" fill={kind === 'build' ? color : '#fff'} />
          {kind === 'diagram' && <line x1="50" y1="22" x2="80" y2="47" stroke={color} strokeWidth="6" strokeLinecap="round" />}
        </g>
      )}
      {kind === 'memory' && (
        <g>
          <circle cx="80" cy="45" r="28" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
          <circle cx="80" cy="45" r="16" fill="#fff" />
          <text x="80" y="51" textAnchor="middle" fontWeight="900" fontSize="17" fill={color}>
            F
          </text>
        </g>
      )}
      {kind === 'ear' && (
        <g fill={color}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const h = [18, 34, 50, 64, 46, 28, 16][i];
            return <rect key={i} x={46 + i * 9} y={45 - h / 2} width="5" height={h} rx="2.5" opacity={0.5 + i * 0.07} />;
          })}
        </g>
      )}
      {kind === 'metro' && (
        <g>
          <path d="M62 82h40L90 14H74z" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="2" />
          <line x1="82" y1="70" x2="98" y2="24" stroke={color} strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {kind === 'rhythm' && (
        <g fontSize="24" fontWeight="900" fill="#fff">
          <text x="44" y="40" opacity=".6">
            ↓
          </text>
          <text x="64" y="40" fill={color}>
            ↓
          </text>
          <text x="84" y="40" opacity=".6">
            ↑
          </text>
          <text x="54" y="74" opacity=".6">
            ↑
          </text>
          <text x="74" y="74" fill={color}>
            ↓
          </text>
        </g>
      )}
      {kind === 'bolt' && <path d="M84 10L56 50h20l-6 32 30-44H80z" fill={color} />}
      <rect width="120" height="90" fill={`url(#fade${kind})`} />
    </svg>
  );
}

function ToolCard({ t }: { t: ToolDef }) {
  const stat = useApp((s) => s.tools[t.id]);
  return (
    <button className="card tap" onClick={() => go('/tool/' + t.id)} style={{ position: 'relative', overflow: 'hidden', minHeight: 92, padding: '16px 120px 16px 16px' }}>
      <Art kind={t.art} color={t.color} />
      <div className="row gap-s">
        <span className="title-s">{t.title}</span>
      </div>
      <div className="tiny muted" style={{ marginTop: 2 }}>
        {t.desc}
      </div>
      {stat ? (
        <div className="row gap-s mt-s">
          <Stars value={stat.stars} size={13} />
          <span className="tiny dim">
            {stat.plays} {stat.plays === 1 ? 'partida' : 'partidas'}
          </span>
        </div>
      ) : (
        <div className="row gap-s mt-s">
          <Stars value={0} size={13} />
          <span className="tiny dim">Nuevo</span>
        </div>
      )}
    </button>
  );
}

export function ToolsScreen() {
  const tools = useApp((s) => s.tools);
  const mastered = useApp((s) => s.chordsMastered.length);
  const totalStars = Object.values(tools).reduce((a, t) => a + t.stars, 0);
  return (
    <div className="screen">
      <div className="row between" style={{ minHeight: 52 }}>
        <h1 className="title-l">Práctica</h1>
        <span className="chip xp">
          <Icon name="star" size={14} style={{ color: 'var(--amber)' }} /> {totalStars}
        </span>
      </div>
      <div className="grid-2 mt">
        <div className="card">
          <div className="eyebrow">Acordes dominados</div>
          <div className="title-l grad-text">{mastered}</div>
        </div>
        <div className="card">
          <div className="eyebrow">Herramientas</div>
          <div className="title-l mint">{Object.keys(tools).length}/9</div>
        </div>
      </div>
      <div className="section-head">
        <h2 className="title-m">Domina los acordes</h2>
      </div>
      <div className="col" style={{ gap: 10 }}>
        {CHORD_TOOLS.map((t) => (
          <ToolCard key={t.id} t={t} />
        ))}
      </div>
      <div className="section-head">
        <h2 className="title-m">Ritmo y técnica</h2>
      </div>
      <div className="col" style={{ gap: 10 }}>
        {RHYTHM_TOOLS.map((t) => (
          <ToolCard key={t.id} t={t} />
        ))}
      </div>
    </div>
  );
}

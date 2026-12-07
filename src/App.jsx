import React, { useEffect, useState } from 'react';
import { TOOLS, GROUPS } from './tools.js';
import ToolPage from './components/ToolPage.jsx';
import AuthModal from './components/AuthModal.jsx';

const THEMES = [['glass', 'Glassy'], ['light', 'Light'], ['dark', 'Dark']];

function useHashRoute() {
  const get = () => window.location.hash.replace(/^#\/?/, '');
  const [route, setRoute] = useState(get());
  useEffect(() => {
    const on = () => { setRoute(get()); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export default function App() {
  const [theme, setTheme] = useState(localStorage.getItem('cv_theme') || 'glass');
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('cv_user') || 'null'));
  const [auth, setAuth] = useState(null); // 'signin' | 'signup' | null
  const [menu, setMenu] = useState(false);
  const [filter, setFilter] = useState('All');
  const route = useHashRoute();
  const tool = TOOLS.find((t) => t.id === route);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('cv_theme', theme); }, [theme]);

  const authed = (u) => { setUser(u); localStorage.setItem('cv_user', JSON.stringify(u)); setAuth(null); };
  const signOut = () => { setUser(null); localStorage.removeItem('cv_user'); setMenu(false); };
  const history = user ? JSON.parse(localStorage.getItem('cv_history_' + user.email) || '[]') : [];

  return (
    <>
      <div className="bg-orbs" aria-hidden><i /><i /><i /></div>
      <header className="topbar">
        <a className="logo" href="#/">
          <span className="logo-mark">⇄</span> Convertly
        </a>
        <nav className="nav">
          {GROUPS.map((g) => (
            <a key={g} href="#/" onClick={() => setFilter(g)}>{g}</a>
          ))}
        </nav>
        <div className="right">
          <div className="theme-switch" role="radiogroup" aria-label="Theme">
            {THEMES.map(([k, l]) => (
              <button key={k} className={theme === k ? 'on' : ''} onClick={() => setTheme(k)} title={`${l} theme`}>
                {k === 'glass' ? '◈' : k === 'light' ? '☀' : '☾'} <span>{l}</span>
              </button>
            ))}
          </div>
          {user ? (
            <div className="user">
              <button className="avatar" onClick={() => setMenu(!menu)}>{user.name[0].toUpperCase()}</button>
              {menu && (
                <div className="menu card">
                  <div className="menu-head"><b>{user.name}</b><span className="muted small">{user.email}</span></div>
                  <div className="menu-sub muted small">Recent</div>
                  {history.length ? history.slice(0, 5).map((h, i) => (
                    <div key={i} className="hist small"><b>{h.tool}</b><span className="muted">{h.files[0]}{h.files.length > 1 ? ` +${h.files.length - 1}` : ''}</span></div>
                  )) : <div className="muted small hist">No files yet</div>}
                  <button className="btn ghost wide sm" onClick={signOut}>Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <>
              <button className="btn ghost sm" onClick={() => setAuth('signin')}>Sign in</button>
              <button className="btn primary sm" onClick={() => setAuth('signup')}>Sign up</button>
            </>
          )}
        </div>
      </header>

      <main>
        {tool ? (
          <ToolPage tool={tool} user={user} onBack={() => (window.location.hash = '#/')} onNeedAuth={() => setAuth('signup')} />
        ) : (
          <>
            <section className="hero">
              <div className="pill">🔒 100% private · files never leave your device</div>
              <h1>Compress, convert & resize<br /><span className="grad">any file, in seconds.</span></h1>
              <p className="muted lead">Images, PDFs, Word, GIFs and videos. Hit exact sizes like <b>under 50 KB</b> or <b>up to 500 KB</b>, keep the quality high, and check every result with a before / after slider.</p>
              <div className="hero-cta">
                <a className="btn primary lg" href="#/compress-image">Compress an image</a>
                <a className="btn ghost lg" href="#/compress-pdf">Compress a PDF</a>
                <a className="btn ghost lg" href="#/form-photo">Photo for forms</a>
              </div>
            </section>

            <div className="filters">
              {['All', ...GROUPS].map((g) => (
                <button key={g} className={`chip ${filter === g ? 'on' : ''}`} onClick={() => setFilter(g)}>{g}</button>
              ))}
            </div>
            <section className="grid">
              {TOOLS.filter((t) => filter === 'All' || t.group === filter).map((t) => (
                <a key={t.id} className="card tool-card" href={`#/${t.id}`}>
                  <span className="tool-icon">{t.icon}</span>
                  <h3>{t.title}</h3>
                  <p className="muted">{t.desc}</p>
                  <span className="tag">{t.group}</span>
                </a>
              ))}
            </section>

            <section className="features">
              {[
                ['🎯', 'Exact target sizes', 'Under 20/50/100/200 KB for forms, or any custom size. Go up as well as down.'],
                ['💎', 'Quality first', 'Smart search keeps full resolution while quality stays high, and only then scales down.'],
                ['↔️', 'Before / after slider', 'Drag to compare, zoom in up to 4× to check fine detail.'],
                ['⚡', 'Batch & ZIP', 'Drop many images at once and download them together.'],
              ].map(([i, t, d]) => (
                <div className="card feat" key={t}><span>{i}</span><h4>{t}</h4><p className="muted">{d}</p></div>
              ))}
            </section>
          </>
        )}
      </main>
      <footer className="muted small">Convertly prototype · Everything runs in your browser.</footer>

      {auth && <AuthModal mode={auth} setMode={setAuth} onClose={() => setAuth(null)} onAuthed={authed} />}
    </>
  );
}

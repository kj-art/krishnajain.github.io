// Title Card direction — full portfolio page.
// Data is reproduced from the original site so each section has real content.
// Visual language: chunky color-blocked plaques, hard ink borders, drop shadows,
// the portrait's own palette only (cobalt, magenta, tan, brown, cream, ink).

const { useState, useEffect } = React;
const mediaRatio = window.mediaRatio || (() => undefined);

// ─── SHARED CONTENT ─────────────────────────────────────────────────
// All copy, data, and links live in portfolio-data.js (loaded before this
// script via <script src> tag). Edit that file to change content; this
// file just lays it out.
const P = window.PORTFOLIO;
const NAV_SECTIONS = P.navSections;
const YT_ID = P.reel.ytId;
const employers = P.employers;
const pipelineWork = P.pipelineWork;
const skillGroups = P.skillGroups;
const galleryItems = P.galleryItems;
const devlogEntries = P.devlogEntries;

// ─── ICONS ──────────────────────────────────────────────────────────
const LinkedInIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.95v5.66H9.36V9h3.41v1.56h.05c.47-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.55C0 23.23.79 24 1.77 24h20.45C23.2 24 24 23.23 24 22.27V1.72C24 .77 23.2 0 22.22 0z"/></svg>
);
const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.9 1.2 1.9 1.2 1.1 1.9 2.9 1.4 3.6 1 .1-.8.4-1.4.8-1.7-2.7-.3-5.5-1.3-5.5-6 0-1.3.5-2.4 1.2-3.2-.1-.4-.5-1.6.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.6.2 2.8.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3"/></svg>
);
const ItchIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.5 1.7C2.4 2.4.1 5 0 5.7v1c0 1.3 1.2 2.4 2.3 2.4 1.3 0 2.4-1.1 2.4-2.4 0 1.3 1 2.4 2.4 2.4 1.3 0 2.3-1.1 2.3-2.4 0 1.3 1.1 2.4 2.4 2.4h.4c1.3 0 2.4-1.1 2.4-2.4 0 1.3 1 2.4 2.3 2.4 1.4 0 2.4-1.1 2.4-2.4 0 1.3 1.2 2.4 2.4 2.4 1.2 0 2.3-1.1 2.3-2.4v-1c-.1-.7-2.4-3.3-3.5-4C20.7 1.6 16 1.5 12 1.5c-4 0-8.7.1-8.5.2zM10 9.6c-.5.7-1.4 1.2-2.3 1.2a3 3 0 0 1-2.4-1.2c-.6.7-1.4 1.2-2.4 1.2H3l1 4.7c.4 2.2 1 4.5 1.4 6 .8 1.4 5.6.9 6.6.9s5.8.5 6.6-.9c.4-1.5 1-3.8 1.4-6l1-4.7H21a3 3 0 0 1-2.4-1.2A3 3 0 0 1 16.3 11a3 3 0 0 1-2.3-1.2c-.6.7-1.2 1.2-2 1.2-.6 0-1.4-.5-2-1.2zm-1 3l1.4.1 1 .5c.3.3.5.6.5.9 0 .8-1 1.5-2.3 1.5-.4 0-.8 0-1.2-.2 0 0 1.7 2.5 4 2.6 2.2-.1 4-2.6 4-2.6-.4.2-.8.2-1.2.2-1.3 0-2.3-.7-2.3-1.5 0-.3.2-.6.4-.9.3-.2.7-.4 1.1-.5h1.3z"/></svg>
);

function SocialChips({ variant }) {
  return (
    <>
      {P.socials.map(s => {
        const Icon = s.id === 'linkedin' ? LinkedInIcon : s.id === 'github' ? GitHubIcon : ItchIcon;
        return (
          <a key={s.id} href={s.href} target="_blank" rel="noopener" className={`chip ${variant || ''}`}>
            <Icon /> {s.label.toUpperCase()}
          </a>
        );
      })}
    </>
  );
}

// ─── DARK MODE ──────────────────────────────────────────────────────
function useDarkMode() {
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);
  return [dark, setDark];
}

// ─── HEX ECHO SVG (matches the portrait's pentagon-pipe frame) ──────
// Hex outline, rendered slightly larger than the portrait and offset
// to the lower-right, like a stamp registration mark.
function HexEcho() {
  // flat-top hex with a slight horizontal stretch to echo the portrait's hex
  const pts = '12,50 35,8 88,8 108,50 88,92 35,92';
  return (
    <svg viewBox="0 0 120 100" preserveAspectRatio="none">
      <polygon points={pts} fill="var(--magenta-lt)" stroke="var(--magenta)" strokeWidth="2.5" />
      <polygon points={pts} fill="none" stroke="var(--ink)" strokeWidth="2.5" transform="translate(2.5 2.5)" />
    </svg>
  );
}

// ─── NAV ────────────────────────────────────────────────────────────
function Nav({ dark, setDark }) {
  return (
    <header className="marquee">
      <div className="marquee-top">
        <div className="l">★ KRJ Productions ★</div>
        <div className="r">
          <span>EST. 2006 · A PIPELINE PICTURE</span>
          <button className="theme-toggle" onClick={() => setDark(d => !d)} title="Toggle theme">
            {dark ? '☀ DAY' : '☾ NIGHT'}
          </button>
        </div>
      </div>
      <nav className="marquee-nav">
        {NAV_SECTIONS.map((s, i) => (
          <React.Fragment key={s.id}>
            {i > 0 && <span className="star">★</span>}
            <a href={`#${s.id}`}>{s.label.toUpperCase()}</a>
          </React.Fragment>
        ))}
      </nav>
    </header>
  );
}

// ─── HERO ───────────────────────────────────────────────────────────
function Hero() {
  return (
    <section className="section">
      <div className="tc-bg-burst" />
      <div className="hero">
        <div className="hero-grid">
          <div>
            <div className="presenting">PRESENTING</div>
            <h1 className="hero-name"><span className="hl">Krishna</span><br/>Ramos <span className="hl">Jain!</span></h1>
            <div className="hero-role">{P.role}</div>
            <p className="hero-desc">{parseEmphasis(P.heroBlurb)}</p>
            <div className="hero-ctas">
              <a href="#reel" className="btn-big cobalt">WATCH MY REEL ▶</a>
              <a href="#contact" className="btn-big cream">GET IN TOUCH</a>
            </div>
            <div className="hero-socials">
              {P.resume && (
                <div className="hero-resume">
                  <span className="fr-label">Resume</span>
                  <a className="resume-chip" href={encodeURI(P.resume.pdf)} target="_blank" rel="noopener">PDF ↓</a>
                  <a className="resume-chip" href={encodeURI(P.resume.docx)} download>DOCX ↓</a>
                </div>
              )}
              <SocialChips />
            </div>
          </div>
          <div className="portrait-wrap">
            <div className="portrait-hex"><HexEcho /></div>
            <div className="portrait"><img src={window.mediaUrl('assets/cartoon_self_wrench.png')} alt="Krishna Ramos Jain" /></div>
          </div>
        </div>
      </div>
      <div className="stats-strip">
        {P.stats.slice(0, 3).map((s, i) => (
          <div className="stat" key={i}><div className="n">{s.n}</div><div className="l">{s.label}</div></div>
        ))}
      </div>
    </section>
  );
}

// ─── REEL ───────────────────────────────────────────────────────────
const slugifyTitle = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const goToPost = (e) => {
  const sec = document.getElementById('devlog');
  if (sec) window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' });
  window.location.hash = `devlog/${slugifyTitle(e.title)}`;
};
function ComingMedia({ e }) {
  const yt = e.youtube;
  return (
    <div className="coming-media">
      {yt
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&mute=1&loop=1&playlist=${yt}&controls=0&modestbranding=1&playsinline=1&rel=0`} title={e.title} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media" tabIndex={-1}></iframe>
        : /\.(mp4|webm|mov)$/i.test(e.media)
        ? <video src={e.media} muted loop playsInline autoPlay></video>
        : <img src={e.media} alt={e.title} />}
      <div className="coming-hit"></div>
    </div>
  );
}
const comingKicker = (e) => `${(e.project || 'Mitama-ji').toUpperCase()} · ${e.date.toUpperCase()}`;
function ComingAttractions({ pins }) {
  const strip = <div className="marquee-strip"><span><span className="bulb"></span> COMING ATTRACTIONS</span></div>;
  if (pins.length === 1) {
    const e = pins[0];
    return (
      <div className="reel-frame coming-frame" onClick={() => goToPost(e)} role="link" tabIndex={0} onKeyDown={ev => ev.key === 'Enter' && goToPost(e)}>
        {strip}
        <ComingMedia e={e} />
        <div className="coming-body">
          <div className="coming-kicker">{comingKicker(e)}</div>
          <div className="coming-title">{e.title}</div>
          <div className="coming-cta">READ THE DEVLOG →</div>
        </div>
      </div>
    );
  }
  return (
    <div className="reel-frame coming-frame coming-duo">
      {strip}
      <div className="coming-pair">
        {pins.map((e, i) => (
          <div className="coming-item" key={i} onClick={() => goToPost(e)} role="link" tabIndex={0} onKeyDown={ev => ev.key === 'Enter' && goToPost(e)}>
            <ComingMedia e={e} />
            <div className="coming-cap">
              <div className="coming-kicker">{comingKicker(e)}</div>
              <div className="coming-cap-title">{e.title}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Reel() {
  const [playing, setPlaying] = useState(false);
  const pins = devlogEntries.filter(d => d.pinned).slice(0, 2);
  const pinned = pins.length > 0;
  return (
    <section id="reel" className="section cobalt-wash">
      <div className="wrap">
        <div className="plaque-row"><div className="plaque cobalt"><span className="n">01</span>REEL</div><span className="plaque-sub">Feature Presentation</span></div>
        <div className={pinned ? 'reel-row' : undefined}>
        <div className="reel-frame">
          <div className="marquee-strip">
            <span><span className="bulb"></span><span className="bulb"></span><span className="bulb"></span> NOW SHOWING</span>
            <span style={{ fontSize: 11, letterSpacing: '0.18em' }}>DEMO REEL</span>
          </div>
          {playing ? (
            <div style={{ aspectRatio: '16/9', background: '#000' }}>
              <iframe width="100%" height="100%" src={`https://www.youtube.com/embed/${YT_ID}?autoplay=1`} title="Demo Reel" frameBorder="0" allow="autoplay; encrypted-media" allowFullScreen style={{ border: 0, display: 'block' }} />
            </div>
          ) : (
            <div className="reel-thumb" onClick={() => setPlaying(true)}>
              <img src={`https://img.youtube.com/vi/${YT_ID}/maxresdefault.jpg`} alt="Demo Reel" />
              <div className="reel-play" />
            </div>
          )}
          <div className="reel-caption">★ Eighteen Years of Animation &amp; Pipeline Work ★ Click to Play ★</div>
        </div>
        {pinned && <ComingAttractions pins={pins} />}
        </div>
      </div>
    </section>
  );
}

// ─── CREDITS ────────────────────────────────────────────────────────
function Credits() {
  return (
    <section id="credits" className="section">
      <div className="wrap">
        <div className="plaque-row"><div className="plaque brown"><span className="n">02</span>CREDITS</div><span className="plaque-sub">Also Starring</span></div>
        <div className="employer-stack">
          {employers.map((e, i) => (
            <div className={`employer-card ${i % 2 === 0 ? 'tilt-l' : 'tilt-r'}`} key={i}>
              <div className="employer-head">
                <span className="studio">{e.studio}</span>
                <span className="role">{e.role}</span>
                <span className="tenure">{e.tenure}</span>
              </div>
              <div className="employer-body">
                {e.projects.map((p, j) => (
                  <figure className="poster" key={j}>
                    <div className={`poster-art${p.poster ? '' : ' is-blank'}`}>
                      {p.poster
                        ? <img src={p.poster} alt={`${p.title} poster`} loading="lazy" style={p.posterFit ? { objectFit: p.posterFit, background: p.posterBg } : undefined} />
                        : <div className="poster-blank"><span className="pb-client">{p.client}</span><span className="pb-title">{p.title}</span><span className="pb-studio">{e.studio}</span></div>}
                    </div>
                    <figcaption>
                      <div className="client">{p.client}</div>
                      <div className="title">{p.title}</div>
                    </figcaption>
                  </figure>
                ))}
              </div>
              {e.andMore && <div className="employer-foot">…and more!</div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SkillStrip({ section }) {
  const groups = skillGroups.filter(g => g.section === section);
  if (!groups.length) return null;
  return (
    <div className="skill-strip">
      {groups.map((g, i) => (
        <div className="skill-row" key={i}>
          <h4>{g.title.toUpperCase()}</h4>
          <ul>{g.skills.map((s, k) => <li key={k}>{s.name}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

// ─── PIPELINE ───────────────────────────────────────────────────────
function Pipeline() {
  const [hl, setHl] = useState(null);
  const pslug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  useEffect(() => {
    const go = () => {
      const m = window.location.hash.match(/^#pipeline\/(.+)$/);
      if (!m) return;
      const s = decodeURIComponent(m[1]);
      setTimeout(() => {
        const el = document.getElementById(`pipeline-${s}`);
        if (!el) return;
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 110, behavior: 'smooth' });
        setHl(s); setTimeout(() => setHl(null), 2200);
      }, 300);
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  return (
    <section id="pipeline" className="section tan-wash">
      <div className="wrap">
        <div className="plaque-row"><div className="plaque tan"><span className="n">03</span>PIPELINE</div><span className="plaque-sub">Behind the Scenes</span></div>
        <p className="pipeline-intro">{parseEmphasis(P.pipelineIntro)}</p>
        <div className="pipeline-grid">
          {pipelineWork.map((p, i) => { const s = pslug(p.title); return (
            <div className={`pipeline-card${hl === s ? ' is-hl' : ''}`} id={`pipeline-${s}`} key={i}>
              <div className="top">
                <span className="p-tag">{p.tag}</span>
                {p.selfInitiated && <span className="p-self">SELF-INITIATED</span>}
              </div>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
              <div className="p-tools">
                {p.tools.map((t, j) => <span className="tool-chip" key={j}>{t}</span>)}
              </div>
            </div>
          ); })}
        </div>
      </div>
    </section>
  );
}

// ─── GALLERY ────────────────────────────────────────────────────────
function Gallery() {
  // Every image in display order. A group's images sit together in the run,
  // so the arrows step through a group and then carry on to the next piece.
  const run = [];
  const starts = galleryItems.map(it => {
    const at = run.length;
    if (Array.isArray(it.items)) it.items.forEach((sub, si) => run.push({ ...sub, group: it.label, gi: si, gn: it.items.length }));
    else run.push(it);
    return at;
  });
  const [view, setView] = useState(null);
  const step = (d) => setView(v => (v + d + run.length) % run.length);
  const touchX = React.useRef(null);
  useEffect(() => {
    if (view === null) return;
    const h = (e) => {
      if (e.key === 'Escape') setView(null);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [view]);
  const cur = view === null ? null : run[view];
  return (
    <section id="art" className="section magenta-wash">
      <div className="wrap">
        <div className="plaque-row"><div className="plaque magenta"><span className="n">04</span>ART</div><span className="plaque-sub">On Display</span></div>
        <div className="gallery-grid">
          {galleryItems.map((it, i) => (
            Array.isArray(it.items) ? (
              <div className="gal-item gal-group" key={i} onClick={() => setView(starts[i])}>
                <div className="gal-stack">
                  {it.items.map((sub, si) => {
                    const n = it.items.length;
                    const t = n === 1 ? 0 : si / (n - 1);
                    const top = 40 + t * 20;
                    const left = 30 + t * 40;
                    const tilt = (si % 2 === 0 ? -1 : 1) * (4 + ((si * 7) % 9));
                    return (
                      <img key={si} className="stack-photo" style={{ top: `${top}%`, left: `${left}%`, transform: `translate(-50%, -50%) rotate(${tilt}deg)`, zIndex: n - si }}
                        src={sub.src} alt="" loading="lazy" onError={e => e.currentTarget.style.display = 'none'} />
                    );
                  })}
                </div>
                <div className="gal-group-badge">{it.items.length} PHOTOS</div>
                <div className="gal-label">{it.label}</div>
              </div>
            ) : (
              <div className="gal-item" key={i} onClick={() => setView(starts[i])}>
                {it.type === 'video'
                  ? <video src={it.src} style={{ aspectRatio: mediaRatio(it.src) }} autoPlay loop muted playsInline onError={e => e.currentTarget.closest('.gal-item').style.display = 'none'} />
                  : <img src={it.src} style={{ aspectRatio: mediaRatio(it.src) }} alt={it.label} loading="lazy" onError={e => e.currentTarget.closest('.gal-item').style.display = 'none'} />}
                <div className="gal-label">{it.label}</div>
              </div>
            )
          ))}
        </div>
      </div>
      {cur && (
        <div className="lightbox" onClick={() => setView(null)}
          onTouchStart={e => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={e => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
          }}>
          <button className="lightbox-close" aria-label="Close" onClick={() => setView(null)}>×</button>
          <button className="scrub-arrow left" aria-label="Previous piece" onClick={e => { e.stopPropagation(); step(-1); }}>‹</button>
          <button className="scrub-arrow right" aria-label="Next piece" onClick={e => { e.stopPropagation(); step(1); }}>›</button>
          {cur.type === 'video' || /\.(mp4|webm|mov)$/i.test(cur.src)
            ? <video key={view} src={cur.src} autoPlay loop muted playsInline controls onClick={e => e.stopPropagation()} />
            : <img key={view} src={cur.src} alt={cur.group ? `${cur.label}, ${cur.group}` : cur.label} onClick={e => e.stopPropagation()} />}
          <div className="scrub-counter" onClick={e => e.stopPropagation()}>
            {cur.group ? `${cur.group}, ${cur.gi + 1} / ${cur.gn}: ${cur.label}` : cur.label}
          </div>
        </div>
      )}
    </section>
  );
}

// ─── DEVLOG ─────────────────────────────────────────────────────────
function Devlog() {
  const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const findBySlug = (slug) => devlogEntries.find(e => slugify(e.title) === slug) || null;
  const [open, setOpen] = useState(() => {
    const m = window.location.hash.match(/^#devlog\/(.+)$/);
    return m ? findBySlug(decodeURIComponent(m[1])) : null;
  });
  const [lightbox, setLightbox] = useState(null);
  useEffect(() => {
    const h = (e) => {
      if (e.key !== 'Escape') return;
      if (lightbox) setLightbox(null);
      else if (open) setOpen(null);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, lightbox]);

  // Keep the URL in sync with the open post
  useEffect(() => {
    if (open) {
      history.replaceState(null, '', `#devlog/${slugify(open.title)}`);
    } else if (window.location.hash.startsWith('#devlog/')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, [open]);

  // Open the right post when someone pastes a link or uses back/forward
  useEffect(() => {
    const onHash = () => {
      const m = window.location.hash.match(/^#devlog\/(.+)$/);
      setOpen(m ? findBySlug(decodeURIComponent(m[1])) : null);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // ─── Extra thumbnails ───
  // A card shorter than the tallest card in its row shows its post's extra
  // images under the lead image: every one that fits without making the card
  // taller than that tallest card, skipping any too tall, in post order.
  const gridRef = React.useRef(null);
  const dims = React.useRef({});            // src -> height / width
  const [tick, setTick] = useState(0);
  const relayout = () => setTick(t => t + 1);
  const [extraCount, setExtraCount] = useState({});
  const isVid = (src) => /\.(mp4|webm|mov)$/i.test(src);

  useEffect(() => {
    devlogEntries.forEach(e => (e.extraMedia || []).forEach(m => {
      if (dims.current[m.src]) return;
      if (isVid(m.src)) {
        const v = document.createElement('video');
        v.preload = 'metadata'; v.muted = true;
        v.onloadedmetadata = () => { if (v.videoWidth) { dims.current[m.src] = v.videoHeight / v.videoWidth; relayout(); } };
        v.src = m.src;
      } else {
        const im = new Image();
        im.onload = () => { if (im.naturalWidth) { dims.current[m.src] = im.naturalHeight / im.naturalWidth; relayout(); } };
        im.src = m.src;
      }
    }));
    const ro = new ResizeObserver(relayout);
    if (gridRef.current) ro.observe(gridRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const cards = [...grid.children];
    const rows = {};
    cards.forEach((c, i) => { (rows[c.offsetTop] = rows[c.offsetTop] || []).push(i); });
    const next = {};
    Object.values(rows).forEach(idxs => {
      // Each card's own height without extras (the grid stretches cards, so add up their parts).
      const base = idxs.map(i => {
        let h = cards[i].offsetHeight - cards[i].clientHeight;
        for (const ch of cards[i].children) if (!ch.classList.contains('devlog-extras')) h += ch.offsetHeight;
        return h;
      });
      const max = Math.max(...base);
      idxs.forEach((i, k) => {
        const w = cards[i].clientWidth;
        let h = base[k];
        const picks = [];
        (devlogEntries[i].extraMedia || []).forEach((m, j) => {
          const r = dims.current[m.src];
          if (!r) return;
          const add = w * r + 3;                // image plus its bottom border
          if (h + add > max + 0.5) return;
          h += add; picks.push(j);
        });
        if (picks.length) next[i] = picks;
      });
    });
    setExtraCount(prev => JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
  }, [tick]);

  return (
    <section id="devlog" className="section">
      <div className="wrap">
        <div className="plaque-row"><div className="plaque brown"><span className="n">05</span>DEVLOG</div><span className="plaque-sub">From the Studio</span></div>
        <div className="devlog-grid" ref={gridRef}>
          {devlogEntries.map((e, i) => (
            <div className="devlog-card" key={i} onClick={() => setOpen(e)}>
              {e.youtube
                ? <div className="devlog-media devlog-yt"><iframe src={`https://www.youtube-nocookie.com/embed/${e.youtube}?autoplay=1&mute=1&loop=1&playlist=${e.youtube}&controls=0&modestbranding=1&playsinline=1&rel=0`} title={e.title} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media" tabIndex={-1} loading="lazy"></iframe></div>
                : e.media && /\.(mp4|webm|mov)$/i.test(e.media)
                ? <video className="devlog-media" src={e.media} style={{ aspectRatio: mediaRatio(e.media) }} muted loop playsInline autoPlay preload="metadata" onLoadedMetadata={relayout} />
                : e.media
                ? <img className="devlog-media" src={e.media} style={{ aspectRatio: mediaRatio(e.media) }} alt={e.title} loading="lazy" onLoad={relayout} onError={ev => { ev.currentTarget.style.display = 'none'; relayout(); }} />
                : <div className="devlog-media-placeholder">IMAGE COMING SOON</div>}
              {extraCount[i] && (
                <div className="devlog-extras">
                  {extraCount[i].map(j => e.extraMedia[j]).map((m, j) => isVid(m.src)
                    ? <video key={j} className="devlog-media" src={m.src} style={{ aspectRatio: mediaRatio(m.src) }} muted loop playsInline autoPlay />
                    : <img key={j} className="devlog-media" src={m.src} style={{ aspectRatio: mediaRatio(m.src) }} alt={m.label || ''} />)}
                </div>
              )}
              <div className="devlog-body">
                <div className="devlog-meta">
                  <div className="devlog-tags">
                    {(Array.isArray(e.tag) ? e.tag : e.tag ? [e.tag] : []).map((t, ti) => (
                      <span className="devlog-tag" key={ti}>{t.toUpperCase()}</span>
                    ))}
                  </div>
                  <span className="devlog-date">{e.date}</span>
                </div>
                <div className="devlog-title">{e.title}</div>
                <p className="devlog-desc">{e.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {open && (
        <div className="modal-overlay" onClick={() => setOpen(null)}>
          <div className="modal" onClick={ev => ev.stopPropagation()}>
            <button className="modal-close" onClick={() => setOpen(null)}>×</button>
            <div className="modal-meta">
              <div className="devlog-tags">
                {(Array.isArray(open.tag) ? open.tag : open.tag ? [open.tag] : []).map((t, ti) => (
                  <span className="devlog-tag" key={ti}>{t.toUpperCase()}</span>
                ))}
              </div>
              <span className="devlog-date">{open.date}</span>
            </div>
            <h2>{open.title}</h2>
            <p>{open.desc}</p>
            {open.itchUrl && (
              <a href={open.itchUrl} target="_blank" rel="noopener" className="chip magenta" style={{ marginBottom: 20 }}>
                READ FULL DEVLOG ON ITCH.IO →
              </a>
            )}
            {open.youtube && (
              <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', marginBottom: 20, border: '3px solid var(--ink)', boxShadow: '6px 6px 0 var(--ink)', background: '#000' }}>
                <iframe src={`https://www.youtube-nocookie.com/embed/${open.youtube}?autoplay=1&mute=1&loop=1&playlist=${open.youtube}&playsinline=1&rel=0`} title={open.title} referrerPolicy="strict-origin-when-cross-origin" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen></iframe>
              </div>
            )}
            {open.youtube && (
              <a href={`https://www.youtube.com/watch?v=${open.youtube}`} target="_blank" rel="noopener" style={{ display: 'inline-block', marginBottom: 20 }}>Video not loading? Watch on YouTube →</a>
            )}
            {(!open.youtube || (open.extraMedia || []).length > 0) && <div className="modal-gallery">
              {(open.youtube ? (open.extraMedia || []).map(m => ({ ...m, _cap: true })) : [{ src: open.media, label: open.mediaLabel || open.title, _cap: !!open.mediaLabel }, ...(open.extraMedia || [])]).map((m, j) => (
                <div className="gi" key={j} onClick={() => setLightbox(m)}>
                  {/\.(mp4|webm|mov)$/i.test(m.src)
                    ? <video src={m.src} muted loop playsInline autoPlay />
                    : <img src={m.src} alt={m.label} loading="lazy" />}
                  {m.label && (j > 0 || m._cap) && <div className="gi-cap">{m.label}</div>}
                </div>
              ))}
            </div>}
          </div>
        </div>
      )}

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)} style={{ zIndex: 1000 }}>
          <button className="lightbox-close" onClick={() => setLightbox(null)}>×</button>
          {/\.(mp4|webm|mov)$/i.test(lightbox.src)
            ? <video src={lightbox.src} controls autoPlay loop playsInline onClick={e => e.stopPropagation()} />
            : <img src={lightbox.src} alt={lightbox.label} onClick={e => e.stopPropagation()} />}
        </div>
      )}
    </section>
  );
}

// ─── ABOUT ──────────────────────────────────────────────────────────
function About() {
  return (
    <section id="about" className="section cobalt-wash">
      <div className="wrap">
        <div className="plaque-row"><div className="plaque cobalt"><span className="n">06</span>ABOUT</div><span className="plaque-sub">Meet the Animator</span></div>
        <div className="about-grid">
          <div className="about-text">
            {P.aboutParagraphs.map((para, i) => (
              <p key={i}>{parseEmphasis(para)}</p>
            ))}
          </div>
          <div className="about-stats">
            <div className="about-stat"><div className="n">18</div><div className="l">Years in 2D animation production</div></div>
            <div className="about-stat"><div className="n">40+</div><div className="l">Pipeline tools written</div></div>
            <div className="about-stat"><div className="n">9+</div><div className="l">Productions credited</div></div>
          </div>
        </div>
        <div className="about-skills">
          <h3 className="about-skills-h">Skills</h3>
          <SkillStrip section="about" />
        </div>
      </div>
    </section>
  );
}

// ─── FOOTER ─────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer id="contact">
      <div className="footer-inner">
        <div className="footer-top">
          <div>
            <h3>{P.name.toUpperCase()}</h3>
            <div className="footer-tagline">Pipeline Developer &amp; Animator, 2006 to present.</div>
          </div>
          <div className="footer-email">
            <a href={`mailto:${P.email}`}>{P.email}</a>
          </div>
        </div>
        <div className="footer-bottom" style={{ marginTop: 28 }}>
          <span>© Krishna Ramos Jain</span>
          <span>Fin.</span>
        </div>
      </div>
    </footer>
  );
}

// ─── APP ────────────────────────────────────────────────────────────
function App() {
  const [dark, setDark] = useDarkMode();
  return (
    <>
      <Nav dark={dark} setDark={setDark} />
      <Hero />
      <Reel />
      <Credits />
      <Pipeline />
      <Gallery />
      <Devlog />
      <About />
      <Footer />
    </>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);

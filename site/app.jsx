/* global React, ReactDOM */
const { useEffect, useRef, useState } = React;

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <div className={`nav ${scrolled ? 'scrolled' : ''}`}>
      <div className="container nav-inner">
        <a className="nav-brand" href="#top">
          <img
            className="nav-logo"
            src={scrolled ? 'media/RakshaLogo-ink.svg' : 'media/RakshaLogo-white.svg'}
            alt=""
            aria-hidden="true"
          />
          <span>Raksha</span>
        </a>
        <nav className="nav-links" aria-label="Sections">
          <a href="#vision">Vision</a>
          <a href="#day">A day</a>
          <a href="#vows">Vows</a>
          <a href="#product">Product</a>
          <a href="#garden">The garden</a>
        </nav>
        <a className="btn btn-gold btn-sm" href="#invite">Ask for an angel</a>
      </div>
    </div>
  );
}

// Painted meadow loop (Pixabay "Fantasy meadow landscape", #205736, Pixabay Content License).
// Portrait screens get a 9:16 crop framed on the arc so they don't download pixels they'd crop away.
// The poster paints first; the video fades in only once frames are actually playing.
const PORTRAIT = '(max-aspect-ratio: 4/5)';

function HeroMedia() {
  const videoRef = useRef(null);
  const [portrait, setPortrait] = useState(() => window.matchMedia(PORTRAIT).matches);
  const [playing, setPlaying] = useState(false);
  const still = window.reducedMotion();
  const variant = portrait ? 'mobile' : 'desktop';

  useEffect(() => {
    const mq = window.matchMedia(PORTRAIT);
    const onChange = (e) => setPortrait(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    setPlaying(false);
    // React doesn't reflect `muted` to the DOM attribute; iOS refuses autoplay without it.
    v.muted = true;
    const p = v.play();
    if (p && p.catch) p.catch(() => {}); // Low Power Mode etc.: the poster stays.
  }, [variant]);

  return (
    <div className="hero-media" aria-hidden="true">
      <picture>
        <source media={PORTRAIT} srcSet="media/hero-poster-mobile.jpg" />
        <img src="media/hero-poster-desktop.jpg" alt="" decoding="async" fetchpriority="high" />
      </picture>
      {!still && (
        <video
          key={variant}
          ref={videoRef}
          className={playing ? 'on' : ''}
          src={`media/hero-${variant}.mp4`}
          autoPlay muted loop playsInline preload="auto"
          disablePictureInPicture
          onPlaying={() => setPlaying(true)}
        />
      )}
    </div>
  );
}

function Hero() {
  const ref = useRef(null);
  // Scroll offset as a CSS var drives the parallax layers without re-rendering.
  useEffect(() => {
    if (window.reducedMotion()) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = Math.min(window.scrollY, 1400);
        ref.current.style.setProperty('--sy', y.toFixed(1));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section className="hero" id="top" ref={ref}>
      <HeroMedia />
      <div className="hero-scrim" aria-hidden="true" />
      <window.Motes kind="light" density={0.00003} />

      <div className="hero-jp" aria-hidden="true">
        <span className="kanji">守護天使</span>
        <span className="romaji">shugo tenshi</span>
      </div>

      <div className="container hero-copy">
        <h1>A guardian angel<br />for every person<br />on Earth.</h1>
        <p className="lede">
          Raksha is a mind made in your image. It learns your values, your voice and what you’re reaching for,
          then watches over you in a world full of machines, so you can spend your life on what only you can do.
        </p>
        <div className="cta-row">
          <a className="btn btn-gold" href="#invite">Ask for an angel</a>
          <a className="btn btn-glass" href="#product">See what’s real today</a>
        </div>
        <p className="hero-pill">Now running on macOS · local-first · open weights</p>
      </div>

      <window.CloudBank className="hero-bank" seed={7} />
    </section>
  );
}

// ---------- Cookie notice (Google Analytics opt-out) ----------
// Shown once until the visitor chooses; the choice is remembered locally.
// Analytics only runs for visitors who have not opted out (see privacy.html#cookies).
function CookieNotice() {
  const [visible, setVisible] = useState(() => {
    try { return !localStorage.getItem('raksha-cookie-choice'); } catch { return false; }
  });
  if (!visible) return null;
  const choose = (v) => {
    try { localStorage.setItem('raksha-cookie-choice', v); } catch {}
    if (v === 'accepted' && typeof window.__loadGTM === 'function') window.__loadGTM();
    setVisible(false);
  };
  return (
    <div className="cookie-bar" role="region" aria-label="Cookie notice">
      <p>
        We use cookies for anonymized usage analytics to understand what helps.
        Opt out anytime — see <a href="privacy.html#cookies">privacy</a>.
      </p>
      <div className="cookie-actions">
        <button className="cookie-opt" onClick={() => choose('opted-out')}>Opt out</button>
        <button className="cookie-accept" onClick={() => choose('accepted')}>Got it</button>
      </div>
    </div>
  );
}

function App() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <window.Vision />
        <window.ADay />
        <window.Vows />
        <window.Knowing />
        <window.Product />
        <window.Garden />
        <window.Invitation />
      </main>
      <window.Footer />
      <CookieNotice />
    </>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);

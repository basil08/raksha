/* global React */
// Illustration + motion primitives for the landing page. All art is procedural SVG/canvas.
const { useEffect, useRef, useState, useMemo } = React;

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useInView(ref, threshold = 0.2) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return inView;
}

// ---------- Brand mark: halo over a pair of wings ----------
function HaloMark({ size = 28, color = 'currentColor', halo = 'var(--gold-lt)' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="12" rx="13" ry="4" fill="none" stroke={halo} strokeWidth="2.6" />
      <path d="M29 36 C 22 24, 12 19, 3 21 C 7 25, 8 30, 12 33 C 9 34, 8 36, 10 38 C 14 37, 16 40, 18 44 C 22 41, 26 39, 29 36 Z" fill={color} />
      <path d="M35 36 C 42 24, 52 19, 61 21 C 57 25, 56 30, 52 33 C 55 34, 56 36, 54 38 C 50 37, 48 40, 46 44 C 42 41, 38 39, 35 36 Z" fill={color} />
      <circle cx="32" cy="30" r="3.4" fill={halo} />
    </svg>
  );
}

// ---------- Clouds ----------
// Ellipse clusters pushed through fractal-noise displacement read as painted cumulus.
// Four stacked passes give underside shadow, mid tone, a sunlit rim and the white body.
function CloudBank({ seed = 7, count = 24, height = 340, className = '' }) {
  const blobs = useMemo(() => {
    const r = mulberry32(seed);
    return Array.from({ length: count }, (_, i) => {
      const ry = 70 + r() * 100;
      return {
        cx: (i / (count - 1)) * 1600 - 80 + (r() - 0.5) * 60,
        cy: height - ry * 0.3 - r() * 50,
        rx: 90 + r() * 120,
        ry,
      };
    });
  }, [seed, count, height]);
  const id = `bank-${seed}`;
  const shapes = blobs.map((b, i) => <ellipse key={i} {...b} />);
  return (
    <svg className={className} viewBox={`0 0 1440 ${height}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <filter id={id} x="-10%" y="-40%" width="120%" height="180%">
          <feTurbulence type="fractalNoise" baseFrequency="0.008 0.013" numOctaves="5" seed={seed} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="110" xChannelSelector="R" yChannelSelector="B" result="d" />
          <feGaussianBlur in="d" stdDeviation="6" />
        </filter>
      </defs>
      <g filter={`url(#${id})`}>
        <g fill="#C3D5EF" transform="translate(0 24)">{shapes}</g>
        <g fill="#DCE8F8" transform="translate(0 12)">{shapes}</g>
        <g fill="#FFF0CF" transform="translate(0 -7)">{shapes}</g>
        <g fill="#FFFFFF">{shapes}</g>
        <rect x="-100" y={height - 70} width="1640" height="200" fill="#FBFDFF" />
      </g>
    </svg>
  );
}

// ---------- Particle field: rising light motes or falling petals ----------
function Motes({ kind = 'light', density = 0.00007, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (reducedMotion()) return;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const rnd = Math.random;
    let w = 0, h = 0, parts = [], raf, visible = true;

    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const sc = sprite.getContext('2d');
    const g = sc.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,250,230,1)');
    g.addColorStop(0.25, 'rgba(255,236,180,0.6)');
    g.addColorStop(1, 'rgba(255,236,180,0)');
    sc.fillStyle = g;
    sc.fillRect(0, 0, 64, 64);

    const make = (anywhere) => ({
      x: rnd() * w,
      y: anywhere ? rnd() * h : (kind === 'light' ? h + 10 : -10),
      s: kind === 'light' ? 4 + rnd() * 14 : 4 + rnd() * 5,
      vy: kind === 'light' ? -(0.12 + rnd() * 0.35) : 0.35 + rnd() * 0.55,
      vx: kind === 'light' ? (rnd() - 0.5) * 0.15 : 0.2 + rnd() * 0.4,
      ph: rnd() * Math.PI * 2,
      rot: rnd() * Math.PI * 2,
      vr: (rnd() - 0.5) * 0.03,
      hue: rnd(),
    });

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      parts = Array.from({ length: Math.round(w * h * density) }, () => make(true));
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (!visible) return;
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.ph += 0.012;
        p.x += p.vx + Math.sin(p.ph) * 0.3;
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y < -20 || p.y > h + 20 || p.x > w + 20) Object.assign(p, make(false));
        if (kind === 'light') {
          ctx.globalAlpha = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(p.ph * 2.3));
          ctx.drawImage(sprite, p.x - p.s, p.y - p.s, p.s * 2, p.s * 2);
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.55 + 0.45 * Math.sin(p.ph * 3));
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = p.hue > 0.75 ? '#FFFFFF' : p.hue > 0.35 ? '#F7C3D4' : '#F2A9C0';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.s, p.s * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    };

    resize();
    draw();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [kind, density]);
  return <canvas ref={ref} className={`motes ${className}`} aria-hidden="true" />;
}

// ---------- Emblems for the vows ----------
const EMBLEMS = {
  amplify: <><circle cx="24" cy="31" r="5" /><path d="M24 22 V7 M16 24 L8 14 M32 24 L40 14 M13 32 H4 M35 32 H44" /></>,
  mind: <><ellipse cx="24" cy="7" rx="10" ry="3" /><circle cx="24" cy="28" r="13" /><path d="M16 28 Q24 20 32 28 Q24 36 16 28 Z" /><circle cx="24" cy="28" r="2.2" /></>,
  key: <><circle cx="15" cy="24" r="7.5" /><path d="M22.5 24 H43 M37 24 V31 M42 24 V29" /></>,
  bell: <><path d="M14 33 C 14 19, 18 12, 24 12 C 30 12, 34 19, 34 33 Z M10 33 H38 M21 38 A3 3 0 0 0 27 38 M24 8 V12" /></>,
  sprout: <><path d="M24 43 V20 M24 27 C 14 27, 9 19, 9 12 C 17 12, 24 16, 24 27 M24 22 C 33 22, 39 15, 39 8 C 31 8, 24 12, 24 22" /></>,
};

function Emblem({ name }) {
  return (
    <svg className="emblem" viewBox="0 0 48 48" aria-hidden="true">{EMBLEMS[name]}</svg>
  );
}

Object.assign(window, {
  mulberry32, reducedMotion, useInView,
  HaloMark, CloudBank, Motes, Emblem,
});

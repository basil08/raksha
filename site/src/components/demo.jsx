import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from './art.jsx';

// The pinned film in the vows section. Recorded from the real app and a local model;
// re-record it when the app's UI changes. No captions here, so nothing fights the vows:
//   raksha-demo-wide.mp4   a large app window, for landscape screens
//   raksha-demo-close.mp4  a small app window, so the text stays readable on upright phones
export function DemoFilm() {
  const ref = useRef(null);
  const stopped = useRef(false); // the visitor pressed pause (or asked for less motion): don't restart it
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = ref.current;
    v.muted = true; // React doesn't reflect `muted` to the DOM attribute; iOS needs it to autoplay.
    stopped.current = reducedMotion();
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) v.pause();
      else if (!stopped.current) v.play()?.catch(() => {});
    });
    io.observe(v);
    return () => io.disconnect();
  }, []);

  const toggle = () => {
    const v = ref.current;
    stopped.current = !v.paused;
    if (v.paused) v.play()?.catch(() => {});
    else v.pause();
  };

  return (
    <div className="vows-film">
      <div className="film-frame">
        <video
          ref={ref}
          poster="/media/raksha-demo-wide-poster.webp"
          width="2160" height="1328"
          muted loop playsInline preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          aria-label="Screen recording: the app drafts an email reply, is corrected once, asks to keep the new rules, and follows them on the next email."
        >
          <source src="/media/raksha-demo-close.mp4" type="video/mp4" media="(max-aspect-ratio: 1/1)" />
          <source src="/media/raksha-demo-wide.mp4" type="video/mp4" />
        </video>
      </div>
      <button className="film-toggle" type="button" onClick={toggle} aria-label={playing ? 'Pause the video' : 'Play the video'}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {playing ? <path d="M8 5h3v14H8zM13 5h3v14h-3z" /> : <path d="M8 5l11 7-11 7z" />}
        </svg>
      </button>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import HomeDecoration from "./HomeDecoration";
import ExhibitPhoto from "./ExhibitPhoto";
import usePhotoSwipe from "../utils/usePhotoSwipe";
import useExhibitionRig from "../utils/useExhibitionRig";
import { exhibitionSlots } from "../utils/exhibitionRig";
import "./FullscreenHomeGallery.css";
import "./ExhibitionGallery.css";

export default function FullscreenHomeGallery({ photos, decorationId, onSignOut }) {
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);
  const [neighbors, setNeighbors] = useState(false);
  const [visited, setVisited] = useState(() => new Set());
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 700px)").matches);
  const stage = useRef(null);
  const controls = useRef(null);
  const multiple = photos.length > 1;
  const current = active % Math.max(1, photos.length);
  const slots = useMemo(() => exhibitionSlots(photos.length, current, wide), [photos.length, current, wide]);
  useExhibitionRig(stage, controls, slots, reduced, current, photos);
  const swipe = usePhotoSwipe(multiple, move, ".fullscreen-glass-button", offset => {
    if (offset) setPlaying(false);
    controls.current?.drag(offset);
  });

  useEffect(() => {
    // Start the central request first. Neighbors follow without waiting for it.
    const timer = setTimeout(() => setNeighbors(true), 180);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 700px)");
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { setReduced(query.matches); if (query.matches) setPlaying(false); };
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!playing || !multiple || reduced) return;
    const timer = setInterval(() => {
      if (!document.hidden) {
        controls.current?.direction(1);
        setActive(index => (index + 1) % photos.length);
      }
    }, 6500);
    return () => clearInterval(timer);
  }, [playing, multiple, reduced, photos.length]);
  useEffect(() => {
    if (!neighbors || !photos.length) return;
    setVisited(items => {
      const sources = new Set(photos.filter((photo, index) => slots[index] !== "away" || items.has(photo.src)).map(photo => photo.src));
      if (sources.size === items.size && [...sources].every(src => items.has(src))) return items;
      return sources;
    });
  }, [slots, neighbors, photos]);

  function move(direction) {
    setPlaying(false);
    controls.current?.direction(direction);
    setActive(index => (index + direction + photos.length) % photos.length);
  }
  return <section className="fullscreen-glass exhibition-home" aria-labelledby="fullscreen-glass-title">
    <HomeDecoration presetId={decorationId} />
    <div className="exhibit-stage" ref={stage} data-count={photos.length} role="region" aria-label="University photo exhibition" aria-roledescription="carousel" {...swipe}
      onKeyDown={event => {
        if (!multiple || event.target.closest('.exhibit-error')) return;
        if (["ArrowLeft", "ArrowRight"].includes(event.key)) { event.preventDefault(); move(event.key === "ArrowLeft" ? -1 : 1); }
      }}>
      <div className="exhibit-camera">
        <div className="exhibit-hanging-rail" aria-hidden="true"><i /><i /><i /></div>
        {(photos.length ? photos : [null]).map((photo, index) => {
          const position = slots[index] ?? "center";
          const enabled = index === current || (neighbors && position !== "away") || visited.has(photo?.src);
          return <div key={photo?.src ?? "placeholder"} className="exhibit-rig" data-photo-key={photo?.src ?? "placeholder"}
            data-position={position} role="group" aria-roledescription="slide"
            aria-label={photo ? `Photo ${index + 1} of ${photos.length}` : "Waiting for gallery photos"} inert={position !== "center"}>
            <span className="exhibit-clamp is-left" aria-hidden="true" />
            <span className="exhibit-clamp is-right" aria-hidden="true" />
            <svg className="exhibit-cables" aria-hidden="true" focusable="false" preserveAspectRatio="none">
              <line y1="0" /><line y1="0" />
              <circle className="exhibit-cable-terminal" r="1" /><circle className="exhibit-cable-terminal" r="1" />
            </svg>
            <div className="exhibit-frame" data-position={position}>
              <span className="exhibit-eyelet is-left" aria-hidden="true" />
              <span className="exhibit-eyelet is-right" aria-hidden="true" />
              <ExhibitPhoto photo={photo} priority={index === current} adjacent={position === "left" || position === "right"} enabled={enabled} />
              {multiple && <button type="button" className="exhibit-tap" aria-label="Reveal another photo" tabIndex={position === "center" ? 0 : -1}
                onClick={() => move(1)} />}
            </div>
          </div>;
        })}
      </div>
    </div>
    <button type="button" className="fullscreen-glass-button fullscreen-glass-signout" onClick={onSignOut}>Sign out</button>
    <footer className="fullscreen-glass-caption">
      <div className="fullscreen-glass-copy">
        <p className="site-eyebrow">MTU Freshers’ Welcome</p>
        <h1 id="fullscreen-glass-title">Light, held still.</h1>
        <p>Swipe to browse or tap the glass to reveal another photo.</p>
      </div>
      <div className="fullscreen-glass-tools" aria-label="Gallery controls">
        <span role="status" aria-live="polite" aria-label={photos.length ? `Photo ${current + 1} of ${photos.length}` : "Loading photos"}>
          {photos.length ? String(current + 1).padStart(2, "0") : "—"} / {photos.length ? String(photos.length).padStart(2, "0") : "—"}
        </span>
        <button type="button" className="fullscreen-glass-button" aria-label="Previous photo" disabled={!multiple} onClick={() => move(-1)}>‹</button>
        <button type="button" className="fullscreen-glass-button" aria-label="Next photo" disabled={!multiple} onClick={() => move(1)}>›</button>
        <button type="button" className="fullscreen-glass-button fullscreen-glass-play" disabled={!multiple || reduced}
          title={reduced ? "Automatic playback is off with reduced motion" : undefined} aria-pressed={playing}
          onClick={() => setPlaying(value => !value)}>{playing ? "Pause" : "Play"}</button>
      </div>
    </footer>
  </section>;
}

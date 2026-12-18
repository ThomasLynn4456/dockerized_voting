import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import HomeDecoration from "./HomeDecoration";
import AcrylicExhibitFrame from "./AcrylicExhibitFrame";
import ExhibitPhoto from "./ExhibitPhoto";
import useExhibitionSwipe from "../utils/useExhibitionSwipe";
import useExhibitionRig from "../utils/useExhibitionRig";
import { exhibitionSlots } from "../utils/exhibitionRig";
import { shatterGlass } from "../utils/glassShatter";
import "./FullscreenHomeGallery.css";
import "./ExhibitionGallery.css";
import "./HomeHeroLighting.css";

const EMPTY_PHOTOS = [];
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

export default function FullscreenHomeGallery({ photos = EMPTY_PHOTOS, decorationId, onSignOut, className = "" }) {
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);
  const [neighborGallery, setNeighborGallery] = useState(null);
  const [visited, setVisited] = useState(() => new Set());
  const [dragging, setDragging] = useState(false);
  const [fracture, setFracture] = useState(null);
  const [tapReveals, setTapReveals] = useState(() => new Map());
  const [reduced, setReduced] = useState(() => motionPreference.matches);
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 700px)").matches);
  const stage = useRef(null);
  const rigControls = useRef(null);
  const queuedTap = useRef(0);
  const tapSequence = useRef(0);
  const advanceAutoplay = useEffectEvent(() => move(1, false));
  const multiple = photos.length > 1;
  const neighbors = neighborGallery === photos;
  const current = active % Math.max(1, photos.length);
  const slots = useMemo(() => exhibitionSlots(photos.length, current, wide), [photos.length, current, wide]);

  useExhibitionRig(stage, rigControls, photos, reduced, setActive);

  const swipe = useExhibitionSwipe(multiple, rigControls, isDragging => {
    setDragging(isDragging);
    if (isDragging) {
      cancelTap();
      setPlaying(false);
    }
  });

  useEffect(() => {
    setActive(0);
    setPlaying(false);
    setFracture(null);
    setTapReveals(new Map());
  }, [photos]);

  useEffect(() => () => {
    window.clearTimeout(queuedTap.current);
    queuedTap.current = 0;
  }, [photos]);

  useEffect(() => {
    if (!multiple) return undefined;
    const timer = window.setTimeout(() => setNeighborGallery(photos), 180);
    return () => window.clearTimeout(timer);
  }, [multiple, photos]);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 700px)");
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const update = () => {
      setReduced(motionPreference.matches);
      if (motionPreference.matches) {
        cancelTap();
        setPlaying(false);
      }
    };
    motionPreference.addEventListener("change", update);
    return () => motionPreference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!playing || !multiple || reduced) return undefined;
    const timer = window.setInterval(() => {
      if (!document.hidden) advanceAutoplay();
    }, 6500);
    return () => window.clearInterval(timer);
  }, [playing, multiple, reduced]);

  useEffect(() => {
    if (!neighbors || !photos.length) return;
    setVisited(items => {
      const sources = new Set(photos
        .filter((photo, index) => slots[index] !== "away" || items.has(photo.src))
        .map(photo => photo.src));
      if (sources.size === items.size && [...sources].every(src => items.has(src))) return items;
      return sources;
    });
  }, [slots, neighbors, photos]);

  function cancelTap() {
    if (!queuedTap.current) return;
    window.clearTimeout(queuedTap.current);
    queuedTap.current = 0;
    setFracture(null);
  }

  function move(direction, manual = true) {
    cancelTap();
    if (!photos.length) return;
    if (manual) {
      if (stage.current?.contains(document.activeElement)) stage.current.focus({ preventScroll: true });
      setPlaying(false);
    }
    rigControls.current?.step(direction);
  }

  function tapGlass(event) {
    if (!multiple || queuedTap.current) return;
    if (reduced) {
      move(1);
      return;
    }
    setPlaying(false);
    const bounds = event.currentTarget.getBoundingClientRect();
    const coordinate = (client, edge, size) => Math.max(2, Math.min(98, 100 * (client - edge) / size));
    const x = event.detail ? coordinate(event.clientX, bounds.left, bounds.width) : 50;
    const y = event.detail ? coordinate(event.clientY, bounds.top, bounds.height) : 50;
    const id = ++tapSequence.current;
    const paths = shatterGlass(x, y, id)
      .map(({ points }) => `M${points.map(point => point.join(" ")).join("L")}Z`);
    const incoming = photos[(current + 1) % photos.length].src;
    setFracture({ src: photos[current].src, id, paths: paths.join(" ") });
    queuedTap.current = window.setTimeout(() => {
      queuedTap.current = 0;
      setTapReveals(previous => new Map(previous).set(incoming, id));
      move(1);
    }, 160);
  }

  const slides = photos.length ? photos : [null];

  return <section className={`fullscreen-glass exhibition-home ${className}`.trim()} aria-labelledby="fullscreen-glass-title">
    <HomeDecoration presetId={decorationId} />
    <div className="exhibit-stage" ref={stage} data-count={photos.length}
      role="region" tabIndex={-1} aria-label="University photo exhibition" aria-roledescription="carousel" {...swipe}
      onKeyDown={event => {
        if (!multiple || event.target.closest(".exhibit-error")) return;
        if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
      <div className="exhibit-wall-shadows" aria-hidden="true">
        {slides.map(photo => <span className="exhibit-wall-shadow" key={photo?.src ?? "placeholder"}
          data-photo-key={photo?.src ?? "placeholder"} />)}
      </div>
      <div className="exhibit-camera">
        {slides.map((photo, index) => {
          const position = slots[index] ?? "center";
          const enabled = index === current || (neighbors && position !== "away") || visited.has(photo?.src);
          return <div key={photo?.src ?? "placeholder"} className="exhibit-rig" data-photo-key={photo?.src ?? "placeholder"}
            data-position={position} role="group" aria-roledescription="slide"
            aria-label={photo ? `Photo ${index + 1} of ${photos.length}` : "Waiting for gallery photos"}
            inert={position !== "center" && position !== "left" && position !== "right"}>
            <svg className="exhibit-cables" aria-hidden="true" focusable="false" preserveAspectRatio="none">
              <line y1="0" /><line y1="0" />
              <circle className="exhibit-cable-start" r="1" /><circle className="exhibit-cable-start" r="1" />
              <circle className="exhibit-cable-terminal" r="1" /><circle className="exhibit-cable-terminal" r="1" />
            </svg>
            <AcrylicExhibitFrame position={position}>
              <ExhibitPhoto photo={photo} priority={index === current} adjacent={position === "left" || position === "right"}
                enabled={enabled} visible={position !== "away"} replay={tapReveals.get(photo?.src)} instant={dragging} />
              {fracture && fracture.src === photo?.src && <svg className="exhibit-fracture" key={fracture.id} viewBox="0 0 100 100"
                preserveAspectRatio="none" aria-hidden="true"
                onAnimationEnd={() => setFracture(activeFracture => activeFracture?.id === fracture.id ? null : activeFracture)}>
                <path d={fracture.paths} />
              </svg>}
              {multiple && <button type="button" className="exhibit-tap"
                aria-label={position === "center" ? "Reveal another photo"
                  : photos.length === 2 ? "Show the other photo" : position === "left" ? "Open previous photo" : "Open next photo"}
                tabIndex={position === "center" ? 0 : -1}
                onClick={position === "center" ? tapGlass : event => {
                  const wing = event.currentTarget.closest(".exhibit-rig").dataset.wing;
                  move(wing === "left" ? -1 : 1);
                }} />}
            </AcrylicExhibitFrame>
          </div>;
        })}
      </div>
      <div className="exhibit-rail-assembly" aria-hidden="true">
        <div className="exhibit-hanging-rail"><i /><i /><i /></div>
        {slides.map(photo => <div className="exhibit-carriage" key={photo?.src ?? "placeholder"} data-photo-key={photo?.src ?? "placeholder"}>
          <span className="exhibit-clamp" /><span className="exhibit-clamp" />
        </div>)}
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
        <button type="button" className="fullscreen-glass-button" aria-label="Previous photo" disabled={!multiple}
          onClick={() => move(-1)}>‹</button>
        <button type="button" className="fullscreen-glass-button" aria-label="Next photo" disabled={!multiple}
          onClick={() => move(1)}>›</button>
        <button type="button" className="fullscreen-glass-button fullscreen-glass-play" disabled={!multiple || reduced}
          title={reduced ? "Automatic playback is off with reduced motion" : undefined} aria-pressed={playing}
          onClick={() => setPlaying(value => !value)}>{playing ? "Pause" : "Play"}</button>
      </div>
    </footer>
  </section>;
}

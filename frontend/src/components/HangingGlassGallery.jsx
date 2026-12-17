import { useEffect, useRef, useState } from "react";
import HomeGalleryImage from "./HomeGalleryImage";
import usePhotoSwipe from "../utils/usePhotoSwipe";
import { shatterGlass } from "../utils/glassShatter";
import "./HangingGlassGallery.css";

const SHATTER_DURATION_MS = 850;

export default function HangingGlassGallery({ photos, initialPosition = 0, showFooter = true }) {
  const [position, setPosition] = useState(initialPosition);
  const [loaded, setLoaded] = useState(() => new Set());
  const [impact, setImpact] = useState(null);
  const timer = useRef(0);
  const stage = useRef(null);
  const length = photos.length;
  const current = position < length ? position : 0;
  const hasMore = length > 1;
  const wrap = (index, offset) => (index + offset + length) % length;
  const swipe = usePhotoSwipe(hasMore, move, ".hanging-control");

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function move(offset) {
    window.clearTimeout(timer.current);
    setImpact(null);
    setPosition((old) => wrap(old < length ? old : 0, offset));
  }

  function strike(event) {
    if (impact) return;
    const image = stage.current.querySelector('[data-pane="front"] img');
    if (!image?.naturalWidth || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      move(1);
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const percent = (value, start, size) => Math.max(2, Math.min(98, (value - start) * 100 / size));
    const x = event.detail ? percent(event.clientX, box.left, box.width) : 50;
    const y = event.detail ? percent(event.clientY, box.top, box.height) : 48;
    setImpact({ src: image.currentSrc, pieces: shatterGlass(x, y, Math.round(performance.now())) });
    setPosition(wrap(current, 1));
    timer.current = window.setTimeout(() => setImpact(null), SHATTER_DURATION_MS);
  }

  const visible = new Map([[current, "front"]]);
  if (hasMore) visible.set(wrap(current, 1), "next");
  if (length > 2) visible.set(wrap(current, -1), "previous");

  return (
    <section className="hanging-gallery" aria-label="Hanging glass photo gallery">
      <div className="hanging-stage" ref={stage} {...swipe} onKeyDown={(event) => {
        if (!hasMore || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }}>
        {photos.map((photo, index) => {
          if (!visible.has(index) && !loaded.has(photo.src)) return null;
          const position = visible.get(index) ?? "stored";
          const front = position === "front";
          return (
            <div className="hanging-pane" data-pane={position} key={photo.src} aria-hidden={!front}>
              <div className="hanging-photo">
                <HomeGalleryImage src={photo.src} alt={front ? photo.alt || `Gallery photo ${index + 1}` : ""}
                  onLoad={() => setLoaded((known) => known.has(photo.src) ? known : new Set(known).add(photo.src))} />
              </div>
            </div>
          );
        })}
        {impact && (
          <div className="hanging-shards" aria-hidden="true" style={{
            "--shard-image": `url(${JSON.stringify(impact.src)})`, "--shatter-duration": `${SHATTER_DURATION_MS}ms`,
          }}>
            {impact.pieces.map((piece) => (
              <i key={piece.polygon} style={{ clipPath: piece.polygon,
                "--scatter-x": `${piece.x}%`, "--scatter-y": `${piece.y}%`, "--scatter-angle": `${piece.angle}deg` }} />
            ))}
          </div>
        )}
        {hasMore && (
          <>
            <button className="hanging-trigger" type="button" aria-label="Tap the glass to reveal the next photo" onClick={strike} />
            <button className="hanging-control previous" type="button" aria-label="Previous home gallery photo" onClick={() => move(-1)}>‹</button>
            <button className="hanging-control next" type="button" aria-label="Next home gallery photo" onClick={() => move(1)}>›</button>
          </>
        )}
      </div>
      {hasMore && <div className={showFooter ? "hanging-footer" : "hanging-footer fullscreen-glass-sr"}><span>Tap the glass to reveal the next photo</span>
        <span role="status" aria-label={`Photo ${current + 1} of ${length}`}>{current + 1} / {length}</span></div>}
    </section>
  );
}

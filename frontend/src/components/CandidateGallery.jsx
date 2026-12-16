import { useId, useLayoutEffect, useRef, useState } from "react";
import "./CandidateGallery.css";

function GalleryImage({ src, alt, expanded = false }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="gallery-placeholder">
        Photo unavailable
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className="gallery-image-main"
      loading={expanded ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

export default function CandidateGallery({ candidate, resolveImageUrl, className = "", ready = true }) {
  const images = [...new Set([candidate?.photo, ...(candidate?.gallery || [])]
    .filter((image) => typeof image === "string" && image.trim()))];
  const name = candidate?.name || "Candidate";
  const [position, setPosition] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef(null);
  const touchStart = useRef(null);
  const lastSwipe = useRef(0);
  const titleId = useId();
  const index = position < images.length ? position : 0;
  const source = (ready || expanded) && images.length ? resolveImageUrl(images[index]) : "";
  const photoLabel = `Photo ${index + 1} of ${images.length}`;

  useLayoutEffect(() => {
    if (expanded && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [expanded]);

  function move(direction) {
    setPosition((current) => ((current < images.length ? current : 0) + direction + images.length) % images.length);
  }

  function handleArrows(event) {
    if (images.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }

  const swipeHandlers = images.length > 1 ? {
    onTouchStart(event) {
      lastSwipe.current = 0;
      const { clientX, clientY } = event.touches[0];
      touchStart.current = { clientX, clientY };
    },
    onTouchEnd(event) {
      const start = touchStart.current;
      touchStart.current = null;
      if (!start) return;
      const { clientX, clientY } = event.changedTouches[0];
      const horizontal = start.clientX - clientX;
      if (Math.abs(horizontal) > 45 && Math.abs(horizontal) > Math.abs(start.clientY - clientY)) {
        lastSwipe.current = Date.now();
        move(horizontal > 0 ? 1 : -1);
      }
    },
    onTouchCancel() { touchStart.current = null; },
  } : {};

  function openGallery(event) {
    event.stopPropagation();
    if (event.detail > 0 && Date.now() - lastSwipe.current < 400) return;
    setExpanded(true);
  }

  function arrow(direction) {
    const previous = direction < 0;
    return (
      <button
        type="button"
        className={`gallery-arrow ${previous ? "previous" : "next"}`}
        aria-label={`${previous ? "Previous" : "Next"} photo of ${name}`}
        onClick={(event) => { event.stopPropagation(); move(direction); }}
      >
        <span aria-hidden="true">{previous ? "‹" : "›"}</span>
      </button>
    );
  }

  if (!images.length) {
    return <div className={`candidate-gallery ${className}`}><GalleryImage /></div>;
  }

  return (
    <div className={`candidate-gallery ${className}`} data-ready={ready} onKeyDown={handleArrows}>
      <button className="gallery-viewport" type="button" aria-label={`Enlarge photo of ${name}`} onClick={openGallery} {...swipeHandlers}>
        {ready && <GalleryImage key={source} src={source} alt={`${name}, ${photoLabel.toLowerCase()}`} />}
        <span className="gallery-expand" aria-hidden="true">⤢</span>
      </button>
      {ready && images.length > 1 && (
        <>
          <span className="gallery-count-badge" aria-label={photoLabel} aria-live={expanded ? "off" : "polite"}>{index + 1} / {images.length}</span>
          {arrow(-1)}
          {arrow(1)}
        </>
      )}

      {expanded && <dialog
        ref={dialog}
        className="gallery-lightbox"
        aria-labelledby={titleId}
        onClose={() => setExpanded(false)}
        onClick={(event) => {
          event.stopPropagation();
          if (event.target === event.currentTarget) dialog.current.close();
        }}
      >
        <div className="gallery-lightbox-content">
          <header>
            <div>
              <h2 id={titleId}>{name}</h2>
              <p aria-live="polite">{photoLabel}</p>
            </div>
            <button type="button" className="gallery-close" aria-label="Close photo gallery" autoFocus onClick={() => dialog.current.close()}>×</button>
          </header>
          <div className="gallery-lightbox-photo" {...swipeHandlers}>
            <GalleryImage key={source} src={source} alt={`${name}, ${photoLabel.toLowerCase()}`} expanded />
            {images.length > 1 && <>{arrow(-1)}{arrow(1)}</>}
          </div>
        </div>
      </dialog>}
    </div>
  );
}

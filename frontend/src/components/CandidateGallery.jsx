import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { acquireHeicPreview, hasHeicPreview, isHeicReference } from "../utils/heicPreview";
import PhotoReveal from "./PhotoReveal";
import usePhotoSwipe from "../utils/usePhotoSwipe";
import "./CandidateGallery.css";

const PHOTO_SLOTS = [
  { name: "front", offset: 0 },
  { name: "next", offset: 1 },
  { name: "previous", offset: -1 },
];

function GalleryImage({ src, alt, onReady, expanded = false, background = false, visible = true, completedPhotos }) {
  const [failed, setFailed] = useState(false);
  const [needsPreview, setNeedsPreview] = useState(() => hasHeicPreview(src));
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (!needsPreview) return;
    let active = true;
    const request = acquireHeicPreview(src);
    request.url.then((url) => { if (active) setPreview(url); }, () => { if (active) setFailed(true); });
    return () => {
      active = false;
      request.release();
    };
  }, [needsPreview, src]);

  if (!src || failed) {
    return (
      <span className="gallery-placeholder">
        {src ? "Photo unavailable" : "No photo yet"}
      </span>
    );
  }

  return <PhotoReveal src={needsPreview ? preview || undefined : src}
    className="gallery-image-reveal" imageClassName="gallery-image-main" alt={alt}
    visible={visible} photoKey={src} completedPhotos={completedPhotos}
    placeholder={<span className="gallery-loading">Loading photo…</span>}
    loading={expanded ? "eager" : "lazy"} fetchPriority={expanded ? "high" : background ? "low" : "auto"}
    draggable={false} onReady={onReady}
    onError={() => {
      if (!needsPreview && isHeicReference(src)) setNeedsPreview(true);
      else setFailed(true);
    }} />;
}

export default function CandidateGallery({ candidate, resolveImageUrl, className = "", ready = true }) {
  const images = [...new Set([candidate?.photo, ...(candidate?.gallery || [])]
    .filter((image) => typeof image === "string" && image.trim()))];
  const name = candidate?.name || "Candidate";
  const [position, setPosition] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [loadedImages, setLoadedImages] = useState(() => new Set());
  const [revealedPhotos] = useState(() => new Set());
  const dialog = useRef(null);
  const titleId = useId();
  const index = position < images.length ? position : 0;
  const activeImage = images[index];
  const photoLabel = `Photo ${index + 1} of ${images.length}`;
  const slots = PHOTO_SLOTS.slice(0, images.length);
  const visible = new Map(slots.map(({ name, offset }) => [images[wrapIndex(index, offset)], name]));
  // Keep loaded image elements mounted when their cards move out of the stack.
  const renderedImages = images.filter((image) => visible.has(image) || loadedImages.has(image));

  useLayoutEffect(() => {
    if (expanded && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [expanded]);

  function wrapIndex(current, offset) {
    return (current + offset + images.length) % images.length;
  }

  function move(direction) {
    setPosition((current) => wrapIndex(current < images.length ? current : 0, direction));
  }

  function rememberImage(image) {
    setLoadedImages((loaded) => loaded.has(image) ? loaded : new Set(loaded).add(image));
  }

  function handleArrows(event) {
    if (images.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }

  const swipeHandlers = usePhotoSwipe(images.length > 1, move, ".gallery-arrow");

  function selectPhoto(event, direction) {
    event.stopPropagation();
    move(direction);
  }

  function arrows() {
    if (images.length < 2) return null;
    return (
      <>
        <button className="gallery-arrow previous" type="button" aria-label={`Previous photo of ${name}`}
          onClick={(event) => selectPhoto(event, -1)} />
        <button className="gallery-arrow next" type="button" aria-label={`Next photo of ${name}`}
          onClick={(event) => selectPhoto(event, 1)} />
      </>
    );
  }

  function progress(inLightbox = false) {
    if (images.length < 2) return null;
    return (
      <div className="gallery-position">
        <span className="gallery-count-badge" aria-label={photoLabel}
          aria-live={inLightbox || !expanded ? "polite" : "off"}>{index + 1} / {images.length}</span>
        <span className="gallery-track" aria-hidden="true">
          <span style={{ width: `${((index + 1) / images.length) * 100}%` }} />
        </span>
      </div>
    );
  }

  if (!images.length) {
    return <div className={`candidate-gallery ${className}`}><div className="gallery-stage"><GalleryImage /></div></div>;
  }

  return (
    <div className={`candidate-gallery ${className}`} data-ready={ready} onKeyDown={handleArrows}>
      <div className="gallery-stage gallery-stack" data-stacked={images.length > 1} {...swipeHandlers}>
        {renderedImages.map((image) => {
          const slot = visible.get(image) ?? "parked";
          const isFront = slot === "front";
          return (
            <div className="gallery-sheet" data-slot={slot} key={image} aria-hidden={!isFront}>
              {ready && <GalleryImage src={resolveImageUrl(image)} visible={slot !== "parked"} onReady={() => rememberImage(image)} background={!isFront}
                completedPhotos={revealedPhotos}
                alt={isFront ? `${name}, ${photoLabel.toLowerCase()}` : ""} />}
            </div>
          );
        })}
        <button className="gallery-viewport" type="button" aria-haspopup="dialog"
          aria-label={`Enlarge photo of ${name}`} onClick={(event) => { event.stopPropagation(); setExpanded(true); }}>
          <span className="gallery-expand" aria-hidden="true" />
        </button>
        {slots.slice(1).map(({ name: slot, offset }) => (
          <button className="gallery-peek" type="button" data-slot={slot} key={slot} tabIndex={-1}
            aria-label={`Bring ${slot} photo of ${name} forward`} onClick={(event) => selectPhoto(event, offset)} />
        ))}
        {arrows()}
      </div>
      {progress()}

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
            <h2 id={titleId}>{name}</h2>
            <button type="button" className="gallery-close" aria-label="Close photo gallery" autoFocus onClick={() => dialog.current.close()}>×</button>
          </header>
          <div className="gallery-lightbox-photo" {...swipeHandlers}>
            <GalleryImage key={activeImage} src={resolveImageUrl(activeImage)} alt={`${name}, ${photoLabel.toLowerCase()}`}
              completedPhotos={revealedPhotos} onReady={() => rememberImage(activeImage)} expanded />
            {arrows()}
          </div>
          {progress(true)}
        </div>
      </dialog>}
    </div>
  );
}

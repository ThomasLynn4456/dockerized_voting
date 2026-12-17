import { useLayoutEffect, useRef, useState } from "react";

function imageSources(src) {
  const match = /^\/api\/candidates_images\/([\w-]+\.[a-z0-9]+)$/i.exec(src || "");
  if (!match) return { src };
  const base = `/api/home/gallery/image/${match[1]}`;
  return {
    src: `${base}?width=960`,
    srcSet: [480, 960, 1440].map(width => `${base}?width=${width} ${width}w`).join(", "),
    sizes: "(max-width: 699px) 67vw, 32vw",
  };
}

export default function ExhibitPhoto({ photo, priority = false, adjacent = false, enabled = true }) {
  const img = useRef(null);
  const [state, setState] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [cached, setCached] = useState(false);
  useLayoutEffect(() => {
    if (img.current?.complete && img.current.naturalWidth) {
      setState("ready");
      setCached(true);
    }
  }, [enabled, attempt, photo?.src]);
  async function loaded(event) {
    const element = event.currentTarget;
    try { await element.decode(); } catch { /* onError handles unreadable images. */ }
    if (element === img.current && element.naturalWidth) setState("ready");
  }
  return <div className="exhibit-photo" data-state={state} data-cached={cached} aria-busy={enabled && state === "loading"}>
    {state !== "ready" && <span className="exhibit-shadow" aria-hidden="true" />}
    {photo?.src && enabled && <img key={attempt} ref={img} {...imageSources(photo.src)} alt={photo.alt || "University gallery photo"}
      decoding="async" loading="eager" fetchPriority={priority ? "high" : adjacent ? "auto" : "low"} draggable={false}
      onLoad={loaded} onError={() => setState("error")} />}
    {state === "error" && <div className="exhibit-error"><span>Photo couldn’t load</span><button type="button" className="fullscreen-glass-button"
      onClick={(event) => { event.stopPropagation(); setState("loading"); setAttempt(value => value + 1); }}>Retry photo</button></div>}
  </div>;
}

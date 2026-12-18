import { useState } from "react";
import PhotoReveal from "./PhotoReveal";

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

export default function ExhibitPhoto({ photo, priority, adjacent, enabled, visible, replay, instant }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return <div className="exhibit-photo">
    <PhotoReveal key={attempt} {...imageSources(enabled ? photo?.src : undefined)}
      alt={photo?.alt || "University gallery photo"} visible={visible} replay={replay} instant={instant}
      placeholder={<span className="exhibit-shadow" aria-hidden="true" />}
      fetchPriority={priority ? "high" : adjacent ? "auto" : "low"}
      draggable={false} onError={() => setFailed(true)} />
    {failed && <div className="exhibit-error"><span>Photo couldn’t load</span><button type="button" className="fullscreen-glass-button"
      onClick={(event) => { event.stopPropagation(); setFailed(false); setAttempt(value => value + 1); }}>Retry photo</button></div>}
  </div>;
}

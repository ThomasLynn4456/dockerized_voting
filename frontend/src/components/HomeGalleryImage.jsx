import { useEffect, useState } from "react";
import { acquireHeicPreview, hasHeicPreview, isHeicReference } from "../utils/heicPreview";

export default function HomeGalleryImage({ src, alt, fileName, onLoad }) {
  const [needsPreview, setNeedsPreview] = useState(() => hasHeicPreview(src));
  const [preview, setPreview] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!needsPreview) return;
    const task = acquireHeicPreview(src);
    let active = true;
    task.url.then((url) => { if (active) setPreview(url); }, () => { if (active) setFailed(true); });
    return () => { active = false; task.release(); };
  }, [src, needsPreview]);

  if (failed) return <span className="home-gallery-photo-message">Photo unavailable</span>;
  if (needsPreview && !preview) return <span className="home-gallery-photo-message">Loading photo…</span>;
  return <img src={preview || src} alt={alt} loading="lazy" decoding="async" draggable={false} onLoad={onLoad}
    onError={() => {
      if (!needsPreview && (isHeicReference(src) || isHeicReference(fileName))) setNeedsPreview(true);
      else setFailed(true);
    }} />;
}

import { useLayoutEffect, useRef, useState } from "react";
import "./PhotoReveal.css";

const revealFrames = [
  { clipPath: "inset(0 0 100% 0)" },
  { clipPath: "inset(0 0 0 0)" },
];

// One shared query: every reveal surface observes the same motion preference.
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function RevealSurface({
  className = "", imageClassName, placeholder, visible = true, replay = 0, instant = false,
  completedPhotos, onReady, onError, fallbackSrc, src, photoKey = src, ...imageProps
}) {
  const surface = useRef(null);
  const image = useRef(null);
  const layer = useRef(null);
  const [failed, setFailed] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const [decoded, setDecoded] = useState(false);
  const [inView, setInView] = useState(false);
  const [finished, setFinished] = useState(null);
  const complete = finished === replay;

  useLayoutEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= .03), { threshold: .03 });
    observer.observe(surface.current);
    return () => observer.disconnect();
  }, []);

  async function load(event) {
    const element = event.currentTarget;
    try { await element.decode(); } catch { /* A successfully loaded image can still be displayed. */ }
    if (element !== image.current || !element.naturalWidth) return;
    setDecoded(true);
    onReady?.();
  }

  function fail(event) {
    if (fallbackSrc && src !== fallbackSrc && !usingFallback) {
      setUsingFallback(true);
    } else {
      setFailed(true);
      onError?.(event);
    }
  }

  useLayoutEffect(() => {
    if (!decoded || !visible || !inView || complete || failed) return;
    function finish() {
      if (!replay) completedPhotos?.add(photoKey);
      setFinished(replay);
    }
    if (instant || reducedMotion.matches || (!replay && completedPhotos?.has(photoKey))) {
      finish();
      return;
    }
    const animation = layer.current.animate(revealFrames, {
      duration: 450, easing: "cubic-bezier(.22,.61,.36,1)", fill: "both",
    });
    animation.onfinish = finish;
    const updateMotion = () => { if (reducedMotion.matches) finish(); };
    reducedMotion.addEventListener("change", updateMotion);
    return () => {
      reducedMotion.removeEventListener("change", updateMotion);
      animation.cancel();
    };
  }, [complete, completedPhotos, decoded, failed, instant, inView, photoKey, replay, visible]);

  return (
    <div className={`photo-reveal ${className}`} ref={surface} data-state={failed ? "error" : complete ? "ready" : decoded ? "decoded" : "loading"}>
      {!complete && (placeholder ?? <span className="photo-reveal-placeholder" aria-hidden="true" />)}
      {src && !failed && (
        <div className="photo-reveal-image" data-complete={complete} ref={layer}>
          <img {...imageProps} className={imageClassName} ref={image} src={usingFallback ? fallbackSrc : src}
            decoding="async" onLoad={load} onError={fail} />
        </div>
      )}
    </div>
  );
}

export default function PhotoReveal(props) {
  return <RevealSurface key={props.src} {...props} />;
}

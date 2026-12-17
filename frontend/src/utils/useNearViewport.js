import { useEffect, useRef, useState } from "react";

function createObserver(rootMargin) {
  const callbacks = new Map();
  let observer;

  return (element, callback) => {
    observer ??= new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        const notify = callbacks.get(target);
        callbacks.delete(target);
        observer.unobserve(target);
        notify?.();
      }
    }, { rootMargin });

    callbacks.set(element, callback);
    observer.observe(element);
    return () => {
      callbacks.delete(element);
      observer.unobserve(element);
    };
  };
}

const observeNearby = createObserver("220px 0px");
export const observeEntry = createObserver("0px 0px -64px");
export const observeListEnd = createObserver("0px 0px 360px");

export default function useNearViewport({ eager = false, preload = true } = {}) {
  const ref = useRef(null);
  const [nearby, setNearby] = useState(false);
  const [entry, setEntry] = useState("waiting");
  const supported = typeof IntersectionObserver !== "undefined";
  const ready = eager || nearby || entry !== "waiting" || !supported;

  useEffect(() => {
    if (preload && !ready && ref.current) return observeNearby(ref.current, () => setNearby(true));
  }, [preload, ready]);

  useEffect(() => {
    if (!eager && supported && entry === "waiting" && ref.current) {
      return observeEntry(ref.current, () => setEntry((state) => state === "waiting" ? "visible" : state));
    }
  }, [eager, supported, entry]);

  return { ref, ready, load: () => setEntry("focused"), entry: eager || !supported ? undefined : entry };
}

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

// Reuse the same observers across cards and start media before the visible entrance.
const observeEntry = createObserver("0px 0px -24px");
const observeNearby = createObserver("220px 0px");

export default function useViewportReveal({ preload = false, disabled = false } = {}) {
  const ref = useRef(null);
  const supported = typeof IntersectionObserver !== "undefined";
  const [entered, setEntered] = useState(false);
  const [nearby, setNearby] = useState(false);
  const revealed = !disabled && (entered || !supported);
  const ready = disabled || !preload || !supported || nearby || entered;

  useEffect(() => {
    if (!disabled && supported && !revealed && ref.current) return observeEntry(ref.current, () => setEntered(true));
  }, [disabled, supported, revealed]);

  useEffect(() => {
    if (!ready && ref.current) return observeNearby(ref.current, () => setNearby(true));
  }, [ready]);

  return { ref, revealed, ready, reveal: () => setEntered(true) };
}

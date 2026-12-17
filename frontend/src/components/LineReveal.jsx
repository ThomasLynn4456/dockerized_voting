import { useLayoutEffect, useRef } from "react";
import { observeEntry } from "../utils/useNearViewport";

const edge = "-.18em";
const rightwardFrames = [
  { clipPath: `inset(${edge} calc(100% + .18em) ${edge} ${edge})` },
  { clipPath: `inset(${edge})` },
];

function lineFrames(lineCount) {
  const frame = (lines, offset) => {
    const bottom = lines === 0 ? "calc(100% + .18em)"
      : lines === lineCount ? edge : `${(1 - lines / lineCount) * 100}%`;
    return { offset, clipPath: `inset(${edge} ${edge} ${bottom} ${edge})` };
  };

  const frames = [frame(0, 0)];
  for (let line = 1; line <= lineCount; line += 1) {
    frames.push(frame(line, (line - .22) / lineCount), frame(line, line / lineCount));
  }
  return frames;
}

export default function LineReveal({ as: Element, enabled = true, delay = 0, direction = "down", ...props }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const text = ref.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!enabled || motion.matches || typeof text.animate !== "function") return;

    let animation;
    function reveal() {
      if (motion.matches) return;
      if (direction === "right") {
        animation = text.animate(rightwardFrames, {
          delay,
          duration: 570,
          easing: "cubic-bezier(.23, .65, .3, 1)",
          fill: "backwards",
        });
        return;
      }
      const height = text.clientHeight;
      if (!height) return;
      const lineHeight = Number.parseFloat(getComputedStyle(text).lineHeight) || height;
      const lineCount = Math.max(1, Math.round(height / lineHeight));
      animation = text.animate(lineFrames(lineCount), {
        delay,
        duration: Math.min(1050, lineCount * 230),
        fill: "backwards",
      });
    }

    const bounds = text.getBoundingClientRect();
    let stopObserving;
    if (typeof IntersectionObserver === "undefined" || (bounds.top < window.innerHeight && bounds.bottom > 0)) reveal();
    else stopObserving = observeEntry(text, reveal);

    const stopWhenReduced = () => { if (motion.matches) animation?.cancel(); };
    motion.addEventListener("change", stopWhenReduced);
    return () => {
      stopObserving?.();
      animation?.cancel();
      motion.removeEventListener("change", stopWhenReduced);
    };
  }, [enabled, delay, direction]);

  return <Element {...props} ref={ref} />;
}

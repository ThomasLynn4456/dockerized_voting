import { startTransition, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { observeListEnd } from "../utils/useNearViewport";

const INITIAL_CARDS = 3;

export default function ProgressiveCardGrid({ as: Grid = "section", items, renderCard, moreLabel, eager = false, ...props }) {
  const gridId = useId();
  const grid = useRef(null);
  const moreButton = useRef(null);
  const nextFocusIndex = useRef(null);
  const hasScrolled = useRef(false);
  const [limit, setLimit] = useState(INITIAL_CARDS);
  const visible = eager ? items : items.slice(0, limit);
  const hasMore = visible.length < items.length;

  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === "undefined") return;
    const button = moreButton.current;
    let stopObserving;

    function watchEnd() {
      stopObserving = observeListEnd(button, () => {
        if (document.activeElement === button) {
          button.addEventListener("blur", watchEnd, { once: true });
        } else if (grid.current) {
          const columns = getComputedStyle(grid.current).gridTemplateColumns.trim().split(/\s+/).length;
          const nextRow = limit + columns - (limit % columns);
          startTransition(() => setLimit((current) => Math.max(current, nextRow)));
        }
      });
    }

    function observeAfterScroll() {
      if (window.scrollY <= 0) return;
      hasScrolled.current = true;
      window.removeEventListener("scroll", observeAfterScroll);
      watchEnd();
    }

    if (hasScrolled.current && window.scrollY > 0) watchEnd();
    else window.addEventListener("scroll", observeAfterScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", observeAfterScroll);
      button.removeEventListener("blur", watchEnd);
      stopObserving?.();
    };
  }, [hasMore, limit]);

  useLayoutEffect(() => {
    if (nextFocusIndex.current === null) return;
    const card = grid.current?.children[nextFocusIndex.current];
    nextFocusIndex.current = null;
    card?.focus();
  }, [limit]);

  function showMore() {
    nextFocusIndex.current = visible.length;
    setLimit(limit + INITIAL_CARDS);
  }

  return (
    <Grid {...props} id={gridId} ref={grid}>
      {visible.map(renderCard)}
      {hasMore && (
        <button type="button" className="signin-action card-grid-more" ref={moreButton}
          aria-controls={gridId} onClick={showMore}>{moreLabel}</button>
      )}
    </Grid>
  );
}

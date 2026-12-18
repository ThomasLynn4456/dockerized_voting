import { useRef } from "react";

const SAMPLE_WINDOW = 90;

export default function useExhibitionSwipe(enabled, controls, onDragging) {
  const pointer = useRef(null);
  const suppressClick = useRef(false);

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    if (event.target.closest(".fullscreen-glass-button")) return;
    pointer.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      samples: [{ x: event.clientX, time: event.timeStamp }], dragging: false,
    };
  }

  function update(event) {
    const match = pointer.current;
    if (match?.id !== event.pointerId) return;
    const x = event.clientX - match.x;
    const y = event.clientY - match.y;
    if (!match.dragging) {
      if (Math.max(Math.abs(x), Math.abs(y)) < 7) return;
      if (Math.abs(y) >= Math.abs(x)) {
        pointer.current = null;
        return;
      }
      match.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "true";
      onDragging(true);
      controls.current?.startDrag();
    }
    match.samples = match.samples.filter(sample => event.timeStamp - sample.time < SAMPLE_WINDOW);
    match.samples.push({ x: event.clientX, time: event.timeStamp });
    controls.current?.drag(x);
  }

  function finish(event) {
    const match = pointer.current;
    if (match?.id !== event.pointerId) return;
    pointer.current = null;
    if (!match.dragging) return;

    suppressClick.current = true;
    delete event.currentTarget.dataset.dragging;
    const committed = event.type === "pointerup";
    const first = match.samples.find(sample => event.timeStamp - sample.time < SAMPLE_WINDOW);
    const speed = committed && first
      ? (event.clientX - first.x) / Math.max(12, event.timeStamp - first.time)
      : 0;
    if (committed) controls.current?.drag(event.clientX - match.x);
    controls.current?.endDrag(speed, committed);
    onDragging(false);
  }

  if (!enabled) return {};
  return {
    onPointerDown: start,
    onPointerMove: update,
    onPointerUp: finish,
    onPointerCancel: finish,
    onPointerLeave: event => {
      if (!pointer.current?.dragging) finish(event);
    },
    onLostPointerCapture(event) {
      // Taking over a touch pointer also releases the card's implicit capture.
      if (event.target === event.currentTarget) finish(event);
    },
    onClickCapture: event => {
      if (!suppressClick.current || !event.detail) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

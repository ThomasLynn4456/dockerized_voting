import { useRef } from "react";

export default function usePhotoSwipe(enabled, move, controls, onDrag) {
  const drag = useRef(null);
  const suppressClick = useRef(false);

  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    if (event.target.closest(controls)) return;
    drag.current = {
      pointer: event.pointerId, x: event.clientX, y: event.clientY,
      time: event.timeStamp, width: event.currentTarget.clientWidth, active: false,
    };
  }

  function updateDrag(event) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const dx = event.clientX - current.x;
    const surface = event.currentTarget;
    if (!current.active) {
      const vertical = Math.abs(event.clientY - current.y);
      if (Math.max(Math.abs(dx), vertical) < 7) return;
      if (vertical >= Math.abs(dx)) {
        drag.current = null;
        return;
      }
      current.active = true;
      surface.setPointerCapture(event.pointerId);
      surface.dataset.dragging = "true";
    }
    const limit = current.width * .32;
    const offset = Math.max(-limit, Math.min(dx * .82, limit));
    surface.style.setProperty("--gallery-drag", `${offset}px`);
    onDrag?.(offset);
  }

  function finishDrag(event) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = null;
    if (!current.active) return;
    suppressClick.current = true;
    delete event.currentTarget.dataset.dragging;
    event.currentTarget.style.removeProperty("--gallery-drag");
    onDrag?.(0);
    if (event.type !== "pointerup") return;

    const dx = event.clientX - current.x;
    const distance = Math.abs(dx);
    const speed = distance / Math.max(1, event.timeStamp - current.time);
    const flick = distance >= 26 && speed >= .5;
    if (flick || distance >= Math.min(72, current.width * .2)) move(dx < 0 ? 1 : -1);
  }

  return enabled ? {
    onPointerDown: startDrag,
    onPointerMove: updateDrag,
    onPointerUp: finishDrag,
    onPointerCancel: finishDrag,
    onPointerLeave: finishDrag,
    onLostPointerCapture(event) {
      if (event.target === event.currentTarget) finishDrag(event);
    },
    onClickCapture(event) {
      if (event.detail === 0 || !suppressClick.current) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  } : {};
}

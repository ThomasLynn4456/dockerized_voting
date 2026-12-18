import { useLayoutEffect, useRef } from "react";
import { cableTerminals, carouselOffset, coverflowPose, exhibitionPose, wrapIndex } from "./exhibitionRig";

const slots = ["center", "left", "right", "deep-left", "deep-right"];
const point = (value, min, max) => Math.max(min, Math.min(max, value));

export default function useExhibitionRig(stageRef, controls, photos, reduced, select) {
  const track = useRef({ photos, position: 0, target: 0 });

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const footer = stage.closest(".fullscreen-glass").querySelector(".fullscreen-glass-copy");
    const perspective = Number.parseFloat(getComputedStyle(stage).perspective);
    const state = track.current;
    const count = photos.length;
    if (state.photos !== photos) Object.assign(state, { photos, position: 0, target: 0 });
    const carriages = new Map([...stage.querySelectorAll(".exhibit-carriage")].map(node => [node.dataset.photoKey, node]));
    const shadows = new Map([...stage.querySelectorAll(".exhibit-wall-shadow")].map(node => [node.dataset.photoKey, node]));
    const items = [...stage.querySelectorAll(".exhibit-rig")].map(node => ({
      node,
      carriage: carriages.get(node.dataset.photoKey),
      shadow: shadows.get(node.dataset.photoKey),
      frame: node.querySelector(".exhibit-frame"),
      svg: node.querySelector(".exhibit-cables"),
      cables: node.querySelectorAll(".exhibit-cables line"),
      starts: node.querySelectorAll(".exhibit-cable-start"),
      ends: node.querySelectorAll(".exhibit-cable-terminal"),
    }));
    let width, height, wide, positions, stepWidth;
    let raf = 0;
    let glide = null;
    let drag = null;
    let pendulum = null;

    function paint(item, pose, swing) {
      const { x, z, scale, yaw, tilt, pitch, cable, opacity } = pose;
      const shown = opacity > .005;
      if (item.shown !== shown) {
        item.node.style.visibility = item.carriage.style.visibility = shown ? "visible" : "hidden";
        if (!shown) item.shadow.style.opacity = "0";
        item.shown = shown;
      }
      if (!shown) return;
      item.node.style.transform = `translate3d(${x - pose.frameWidth / 2}px,0,${z}px) rotateY(${yaw}deg) scale(${scale})`;
      item.node.style.opacity = item.carriage.style.opacity = opacity >= .999 ? 1 : opacity;
      item.frame.style.top = `${cable}px`;
      // Pitch pivots along the top edge. Apply it before the roll so the two
      // eyelets still lie exactly on the cable projection's top-edge plane.
      item.frame.style.transform = `rotateZ(${tilt}deg) rotateX(${pitch + swing}deg)`;
      item.frame.style.setProperty("--acrylic-light-angle", `${136 + yaw * .65 + swing * 2}deg`);

      const depth = point((z + 102) / 152, 0, 1);
      const projection = perspective / (perspective - z);
      const shadowWidth = pose.frameWidth * projection * scale * Math.cos(yaw * Math.PI / 180);
      item.shadow.style.width = `${shadowWidth}px`;
      item.shadow.style.height = `${pose.frameHeight * projection * scale}px`;
      const shadowX = x * projection - shadowWidth / 2 + 3 + depth * 21;
      const shadowY = cable * projection * scale + 4 + depth * 24;
      item.shadow.style.transform = `translate(${shadowX}px, ${shadowY}px) rotate(${tilt}deg)`;
      item.shadow.style.setProperty("--hero-frame-depth", depth);
      item.shadow.style.opacity = opacity;

      cableTerminals(width, pose, 0, perspective).forEach(({ clamp, start, x: endX, y }, index) => {
        item.carriage.children[index].style.left = `${clamp}px`;
        item.cables[index].setAttribute("x1", start);
        item.cables[index].setAttribute("x2", endX);
        item.cables[index].setAttribute("y2", y);
        item.starts[index].setAttribute("cx", start);
        item.ends[index].setAttribute("cx", endX);
        item.ends[index].setAttribute("cy", y);
      });
    }

    function draw(now) {
      let wrapping = false;
      const phase = pendulum ? point((now - pendulum.at) / 310, 0, 1) : 1;
      const swing = pendulum && phase < 1
        ? 2.6 * Math.sin(phase * Math.PI * 1.8) * (1 - phase) ** 1.45 * pendulum.direction
        : 0;
      if (phase === 1) pendulum = null;
      items.forEach((item, index) => {
        let offset = carouselOffset(index, state.position, count);
        if (count === 2 && offset === 1 && item.offset < 0) offset = -1;
        // Two photos share one neighboring slot. On reversal, carry that
        // photograph out under the edge fade before it re-enters opposite.
        if (!reduced && count === 2 && Math.abs(offset - item.offset) > 1.4) {
          item.wrap = { from: item.offset, at: now };
        }
        item.offset = offset;
        let opacity = 1;
        if (item.wrap) {
          const elapsed = now - item.wrap.at;
          if (elapsed < 65) {
            const exit = elapsed / 65;
            offset = item.wrap.from + Math.sign(item.wrap.from) * .28 * exit;
            opacity = 1 - exit;
          } else {
            opacity = Math.min(1, (elapsed - 65) / 95);
          }
          if (elapsed < 160) wrapping = true;
          else item.wrap = null;
        }
        const pose = coverflowPose(positions, offset, count, wide);
        if (count <= 1) pose.x = 0;
        pose.opacity *= opacity;
        const wing = offset < 0 ? "left" : "right";
        if (item.node.dataset.wing !== wing) item.node.dataset.wing = wing;
        paint(item, pose, swing * Math.max(.35, 1 - Math.abs(offset) * .4));
      });
      return wrapping;
    }

    function animate(now) {
      raf = 0;
      if (glide) {
        const t = point((now - glide.at) / glide.duration, 0, 1);
        const eased = glide.momentum ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
        state.position = glide.from + (state.target - glide.from) * eased;
        if (t === 1) {
          state.position = state.target;
          pendulum = { at: now, direction: Math.sign(state.target - glide.from) };
          glide = null;
        }
      }
      const wrapping = draw(now);
      if (glide || wrapping || pendulum) schedule();
    }

    function schedule() {
      if (!raf && !reduced) raf = requestAnimationFrame(animate);
    }

    function settle(target, momentum = false) {
      pendulum = null;
      state.target = target;
      select(count ? wrapIndex(target, count) : 0);
      if (reduced || target === state.position) {
        glide = null;
        state.position = target;
        draw(performance.now());
        return;
      }
      const distance = Math.abs(target - state.position);
      const duration = momentum ? point(300 + 155 * distance, 320, 510) : 480;
      glide = { from: state.position, at: performance.now(), duration, momentum };
      schedule();
    }

    function measure() {
      const nextWidth = stage.clientWidth;
      const copyTop = footer.getBoundingClientRect().top - stage.getBoundingClientRect().top;
      const nextHeight = Math.max(240, Math.min(stage.clientHeight, copyTop - 18));
      if (width === nextWidth && height === nextHeight) return;
      width = nextWidth;
      height = nextHeight;
      wide = width >= 700;
      positions = Object.fromEntries(slots.map(slot => [slot, exhibitionPose(slot, width, height, wide)]));
      stepWidth = (positions.right.x - positions.left.x) / 2 || 1;
      const { frameWidth, frameHeight } = positions.center;
      items.forEach(item => {
        item.node.style.width = `${frameWidth}px`;
        item.frame.style.height = `${frameHeight}px`;
        item.svg.style.height = `${height}px`;
        item.svg.setAttribute("viewBox", `0 0 ${frameWidth} ${height}`);
      });
      draw(performance.now());
    }

    state.position = reduced ? state.target : state.position;
    measure();
    if (state.target !== state.position) settle(state.target);
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(footer);

    controls.current = {
      step(direction) {
        drag = null;
        settle(state.target + direction);
      },
      startDrag() {
        glide = null;
        pendulum = null;
        drag = { origin: state.position, target: state.target };
      },
      drag(offset) {
        if (!drag) return;
        drag.position = drag.origin - point(offset / stepWidth, -1.2, 1.2);
        if (!reduced) {
          state.position = drag.position;
          if (draw(performance.now())) schedule();
        }
      },
      endDrag(speed, committed) {
        if (!drag) return;
        const projected = (drag.position ?? drag.origin) - point(speed * 160 / stepWidth, -.85, .85);
        const step = committed ? point(Math.round(projected - drag.origin), -1, 1) : 0;
        const target = drag.target + step;
        drag = null;
        settle(target, true);
      },
    };
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.current = null;
    };
  }, [stageRef, controls, photos, reduced, select]);
}

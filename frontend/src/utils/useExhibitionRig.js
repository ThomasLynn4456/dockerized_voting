import { useLayoutEffect, useRef } from "react";
import { cableTerminals, exhibitionPose } from "./exhibitionRig";

const fields = ["x", "z", "yaw", "tilt", "cable", "opacity"];
const zeroVelocity = () => Object.fromEntries(fields.map(key => [key, 0]));

export default function useExhibitionRig(stageRef, controls, slots, reduced, current, photos) {
  const motion = useRef({ items: new Map(), raf: 0, drag: 0, last: 0, kickAt: 0, direction: 1 });

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const state = motion.current;
    let alive = true;
    const footer = stage.closest(".fullscreen-glass").querySelector(".fullscreen-glass-copy");
    let height;
    let width;

    function paint(item) {
      const { node, pose } = item;
      const angle = pose.tilt + item.swing;
      node.style.transform = `translate3d(${pose.x - pose.frameWidth / 2}px,0,${pose.z}px) rotateY(${pose.yaw}deg)`;
      node.style.width = `${pose.frameWidth}px`;
      node.style.opacity = Math.max(0, Math.min(1, pose.opacity));
      node.style.visibility = pose.opacity < .005 ? "hidden" : "visible";
      const distance = Math.max(0, (pose.z + 300) / 312);
      const frame = item.frame;
      frame.style.height = `${pose.frameHeight}px`;
      frame.style.top = `${pose.cable}px`;
      frame.style.transform = `rotateZ(${angle}deg)`;
      frame.style.setProperty("--frame-shadow-x", `${4 + distance * 11}px`);
      frame.style.setProperty("--frame-shadow-y", `${6 + distance * 17}px`);
      frame.style.setProperty("--frame-shadow-blur", `${8 + distance * 22}px`);
      const svg = item.cables;
      const cableHeight = pose.cable + pose.frameWidth * .1 + 8;
      svg.setAttribute("viewBox", `0 0 ${pose.frameWidth} ${cableHeight}`);
      svg.style.height = `${cableHeight}px`;
      cableTerminals(pose.frameWidth, pose.cable, angle).forEach(({ anchor, x, y }, index) => {
        const line = item.lines[index];
        line.setAttribute("x1", anchor);
        line.setAttribute("x2", x);
        line.setAttribute("y2", y);
        item.ends[index].setAttribute("cx", x);
        item.ends[index].setAttribute("cy", y);
      });
    }

    function stop() {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
      state.last = 0;
    }

    function tick(now) {
      state.raf = 0;
      if (!alive || state.drag) return;
      const dt = Math.min((now - (state.last || now - 16)) / 1000, .032);
      state.last = now;
      const kick = state.kickAt && now >= state.kickAt;
      if (kick) state.kickAt = 0;
      let moving = Boolean(state.kickAt);
      for (const item of state.items.values()) {
        if (item.pose.opacity === 0 && item.target.opacity === 0) continue;
        if (kick && item.target.opacity) item.swingVelocity += state.direction * 10;
        for (const key of fields) {
          const delta = item.target[key] - item.pose[key];
          // A critically damped carriage moves without bouncing along the rail.
          item.velocity[key] += (delta * 100 - item.velocity[key] * 20) * dt;
          item.pose[key] += item.velocity[key] * dt;
          if (Math.abs(delta) > .015 || Math.abs(item.velocity[key]) > .04) moving = true;
          else { item.pose[key] = item.target[key]; item.velocity[key] = 0; }
        }
        // One restrained pendulum impulse near arrival, then complete stillness.
        item.swingVelocity += (-item.swing * 85 - item.swingVelocity * 11) * dt;
        item.swing += item.swingVelocity * dt;
        if (Math.abs(item.swing) > .008 || Math.abs(item.swingVelocity) > .025) moving = true;
        else { item.swing = 0; item.swingVelocity = 0; }
        paint(item);
      }
      if (moving) state.raf = requestAnimationFrame(tick);
      else { state.raf = 0; state.last = 0; }
    }

    function animate() {
      if (!state.raf && !reduced) state.raf = requestAnimationFrame(tick);
    }

    function measure() {
      stop();
      state.drag = 0;
      width = stage.clientWidth;
      const copyTop = footer.getBoundingClientRect().top - stage.getBoundingClientRect().top;
      height = Math.max(240, Math.min(stage.clientHeight, copyTop - 18));
      const visible = new Set();
      stage.querySelectorAll(".exhibit-rig").forEach(node => {
        const key = node.dataset.photoKey;
        visible.add(key);
        const target = exhibitionPose(node.dataset.position, width, height, width >= 700);
        if (stage.dataset.count === "1" && node.dataset.position === "center") target.x = 0;
        const existing = state.items.get(key);
        const item = existing ?? {
          node, frame: node.querySelector(".exhibit-frame"), cables: node.querySelector(".exhibit-cables"),
          lines: node.querySelectorAll(".exhibit-cables line"), ends: node.querySelectorAll(".exhibit-cable-terminal"),
          pose: { ...target }, velocity: zeroVelocity(), swing: 0, swingVelocity: 0,
        };
        item.target = target;
        // Resize or reduced motion always installs a fully attached settled rig.
        if (reduced || existing?.pose.frameWidth !== target.frameWidth || existing?.pose.frameHeight !== target.frameHeight) {
          item.pose = { ...target };
          item.velocity = zeroVelocity();
          item.swing = 0;
          item.swingVelocity = 0;
        }
        // Keep distant, previously hidden frames out of the animation loop.
        if (item.pose.opacity === 0 && target.opacity === 0) item.pose = { ...target };
        state.items.set(key, item);
        paint(item);
      });
      for (const key of state.items.keys()) if (!visible.has(key)) state.items.delete(key);
      animate();
    }

    const changed = state.current !== undefined && state.current !== current;
    if (changed && !reduced) {
      state.direction = state.nextDirection || (current > state.current ? 1 : -1);
      state.kickAt = performance.now() + 480;
    } else if (reduced) state.kickAt = 0;
    state.current = current;
    state.nextDirection = 0;
    measure();
    const observer = new ResizeObserver(() => {
      // ResizeObserver also fires when first attached; don't restart motion for
      // an unchanged size or when a photo decodes in its reserved frame.
      const copyTop = footer.getBoundingClientRect().top - stage.getBoundingClientRect().top;
      const nextHeight = Math.max(240, Math.min(stage.clientHeight, copyTop - 18));
      if (width !== stage.clientWidth || height !== nextHeight) measure();
    });
    observer.observe(stage);
    observer.observe(footer);
    controls.current = {
      direction(value) { state.nextDirection = value; },
      drag(offset) {
        if (reduced) return;
        if (offset) {
          stop();
          const delta = offset - state.drag;
          for (const item of state.items.values()) {
            item.pose.x += delta * (item.node.dataset.position === "center" ? .8 : .45);
            item.velocity.x = 0;
            paint(item);
          }
          state.drag = offset;
        } else {
          // Retain the actual dragged poses. A rapid next swipe retargets them
          // instead of resetting either the frame or its cable endpoints.
          state.drag = 0;
          animate();
        }
      },
    };
    return () => {
      alive = false;
      stop();
      observer.disconnect();
      controls.current = null;
    };
  }, [stageRef, controls, slots, reduced, current, photos]);
}

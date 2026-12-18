export function wrapIndex(index, count) {
  return ((index % count) + count) % count;
}

// Express each unique photograph in the window nearest the track position.
// The ends join behind the outer fade rather than travelling across the room.
export function carouselOffset(index, position, count) {
  if (count < 2) return 0;
  const half = count / 2;
  const offset = wrapIndex(index - position + half, count) - half;
  return offset === -half ? half : offset;
}

// Designed slots, not random scatter. A photo occupies exactly one slot.
export function exhibitionSlots(count, current, wide) {
  const slots = Array(count).fill("away");
  if (!count) return slots;
  const wrap = index => wrapIndex(index, count);
  slots[wrap(current)] = "center";
  if (count > 1) slots[wrap(current + 1)] = "right";
  if (count > 2) slots[wrap(current - 1)] = "left";
  if (wide && count > 3) slots[wrap(current - 2)] = "deep-left";
  if (wide && count > 4) slots[wrap(current + 2)] = "deep-right";
  return slots;
}

export function exhibitionPose(slot, width, height, wide) {
  const frameWidth = width * (wide ? .31 : .66);
  const frameHeight = Math.min(height * .56, 330);
  const cable = height - frameHeight - 14;
  const positions = {
    center: [wide ? -.015 : -.035, 50, 0, .15, 0],
    left: [wide ? -.29 : -.41, -70, 25, -1.8, wide ? -18 : -26],
    right: [wide ? .31 : .40, -70, -25, 1.1, 19],
    "deep-left": [wide ? -.47 : -.79, -96, 29, 1.6, -38],
    "deep-right": [wide ? .49 : .79, -94, -29, -1.3, -12],
    away: [0, -280, 0, 0, -25],
  };
  const [x, z, yaw, tilt, lift] = positions[slot] ?? positions.away;
  return {
    x: width * x, z, yaw, tilt, pitch: slot === "center" ? -2 : -1,
    scale: slot === "center" ? 1 : slot.startsWith("deep") ? .79 : .85,
    cable: Math.max(54, cable + lift), opacity: slot === "away" ? 0 : 1, frameWidth, frameHeight,
  };
}

export function coverflowPose(positions, offset, count, wide) {
  const distance = Math.abs(offset);
  const inward = positions[offset < 0 ? "left" : "right"];
  const outward = positions[offset < 0 ? "deep-left" : "deep-right"];
  const near = distance <= 1 ? positions.center : inward;
  const far = distance <= 1 ? inward : outward;
  // Keep moving past the outer positions so an outgoing slide fades out in
  // the same direction. The hidden slide can then wrap across the track.
  const progress = distance <= 1 ? distance : Math.min(1.65, distance - 1);
  const mix = key => near[key] + (far[key] - near[key]) * progress;
  const edge = Math.min(count / 2, wide ? 2.55 : 1.85);
  const fade = Math.min(.55, Math.max(.25, edge - 1));
  const opacity = count < 3 ? 1 : Math.max(0, Math.min(1, (edge - distance) / fade));
  return {
    frameWidth: near.frameWidth, frameHeight: near.frameHeight, opacity,
    x: mix("x"), z: mix("z"), yaw: mix("yaw"), tilt: mix("tilt"), pitch: mix("pitch"),
    cable: mix("cable"), scale: mix("scale"),
  };
}

// The frame pivots at the midpoint of its top edge. Use the very same angle
// for the SVG cable terminals and the physical eyelets, including mid-swipe.
export function cableTerminals(width, pose, swing, perspective) {
  const { frameWidth, cable, tilt, yaw, x, z, scale = 1 } = pose;
  const radians = (tilt + swing) * Math.PI / 180;
  const yawRadians = yaw * Math.PI / 180;
  const cosYaw = scale * Math.cos(yawRadians);
  const sinYaw = scale * Math.sin(yawRadians);
  const cameraDistance = perspective - z;
  const travel = cable * Math.sin(swing * Math.PI / 180);
  const edge = width * .47 - 5;

  return [12, frameWidth - 12].map(eyelet => {
    const offset = eyelet - frameWidth / 2;
    const projected = perspective * (x + offset * cosYaw) / (cameraDistance + offset * sinYaw);
    // Clamps slide on the rail's front plane. Map the clamped point back to
    // the cable's plane so its upper end meets the visible clamp exactly.
    const anchor = Math.max(-edge, Math.min(edge, projected));
    const start = (anchor * cameraDistance - perspective * x) / (perspective * cosYaw - anchor * sinYaw);
    return {
      clamp: width / 2 + anchor,
      start: frameWidth / 2 + start,
      x: frameWidth / 2 + travel + offset * Math.cos(radians),
      y: cable + offset * Math.sin(radians),
    };
  });
}

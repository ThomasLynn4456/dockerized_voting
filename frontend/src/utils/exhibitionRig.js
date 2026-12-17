// Designed slots, not random scatter. A photo occupies exactly one slot.
export function exhibitionSlots(count, current, wide) {
  const slots = Array(count).fill("away");
  if (!count) return slots;
  const wrap = index => (index + count) % count;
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
    center: [wide ? -.015 : -.035, 12, -.7, .3, 0],
    left: [wide ? -.29 : -.41, -112, 16, -2, wide ? -18 : -26],
    right: [wide ? .31 : .40, -64, -10, 1.1, 19],
    "deep-left": [-.47, -235, 20, 1.6, -38],
    "deep-right": [.49, -192, -17, -1.3, -12],
    away: [0, -280, 0, 0, -25],
  };
  const [x, z, yaw, tilt, lift] = positions[slot] ?? positions.away;
  return { x: width * x, z, yaw, tilt, cable: Math.max(54, cable + lift), opacity: slot === "away" ? 0 : 1, frameWidth, frameHeight };
}

// The frame pivots at the midpoint of its top edge. Use the very same angle
// for the SVG cable terminals and the physical eyelets, including mid-swipe.
export function cableTerminals(width, length, angle) {
  const radians = angle * Math.PI / 180;
  return [12, width - 12].map(anchor => ({
    anchor,
    x: width / 2 + (anchor - width / 2) * Math.cos(radians),
    y: length + (anchor - width / 2) * Math.sin(radians),
  }));
}

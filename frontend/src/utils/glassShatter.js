function randomFromSeed(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function clipToEdge(polygon, axis, edge, sign) {
  const clipped = [];
  for (let index = 0; index < polygon.length; index++) {
    const from = polygon[index];
    const to = polygon[(index + 1) % polygon.length];
    const fromInside = (from[axis] - edge) * sign >= 0;
    const toInside = (to[axis] - edge) * sign >= 0;
    if (fromInside) clipped.push(from);
    if (fromInside !== toInside) {
      const fraction = (edge - from[axis]) / (to[axis] - from[axis]);
      clipped.push(from.map((value, coordinate) => value + (to[coordinate] - value) * fraction));
    }
  }
  return clipped;
}

function area(polygon) {
  return Math.abs(polygon.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = polygon[(index + 1) % polygon.length];
    return sum + x * nextY - y * nextX;
  }, 0)) / 2;
}

// Ring and spoke fractures tile the pane. Coordinates are percentages of the photo.
export function shatterGlass(x, y, seed) {
  const random = randomFromSeed(seed);
  const spokes = 12;
  const reach = Math.hypot(Math.max(x, 100 - x), Math.max(y, 100 - y));
  const base = random() * Math.PI * 2;
  const rings = [0, .07, .16, .31, .49, .72, 1].map((scale, ring, values) => {
    const outer = ring === values.length - 1;
    return Array.from({ length: spokes }, (_, index) => {
      const angle = base + (index + (outer ? 0 : (random() - .5) * .52)) * Math.PI * 2 / spokes;
      const distance = outer ? reach * 1.15 : reach * scale * (.88 + random() * .24);
      return [x + Math.cos(angle) * distance, y + Math.sin(angle) * distance];
    });
  });
  const shards = [];
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let index = 0; index < spokes; index++) {
      const next = (index + 1) % spokes;
      const inside = rings[ring];
      const outside = rings[ring + 1];
      const polygon = ring === 0 ? [[x, y], outside[index], outside[next]]
        : [inside[index], outside[index], outside[next], inside[next]];
      const clipped = [[0, 0, 1], [0, 100, -1], [1, 0, 1], [1, 100, -1]]
        .reduce((points, [axis, edge, sign]) => clipToEdge(points, axis, edge, sign), polygon);
      if (clipped.length < 3 || area(clipped) < .01) continue;
      const center = clipped.reduce(([sumX, sumY], [a, b]) => [sumX + a, sumY + b], [0, 0])
        .map((sum) => sum / clipped.length);
      shards.push({
        points: clipped,
        polygon: `polygon(${clipped.map(([a, b]) => `${a}% ${b}%`).join(",")})`,
        x: (center[0] - x) * .82,
        y: (center[1] - y) * .57 + 23,
        angle: (random() - .5) * 50,
      });
    }
  }
  return shards;
}

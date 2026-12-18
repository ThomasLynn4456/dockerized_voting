import test from "node:test";
import assert from "node:assert/strict";
import { cableTerminals, carouselOffset, coverflowPose, exhibitionPose, exhibitionSlots } from "../src/utils/exhibitionRig.js";
import { shatterGlass } from "../src/utils/glassShatter.js";

function polygonArea(points) {
  return Math.abs(points.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length];
    return sum + x * nextY - y * nextX;
  }, 0)) / 2;
}

test("exhibition slots show each photo at most once across gallery sizes", () => {
  for (let count = 0; count <= 12; count += 1) {
    for (let current = 0; current < Math.max(1, count); current += 1) {
      for (const wide of [false, true]) {
        const slots = exhibitionSlots(count, current, wide);
        assert.equal(slots.length, count);
        assert.equal(slots.filter((slot) => slot === "center").length, count ? 1 : 0);
        const visibleSlots = slots.filter((slot) => slot !== "away");
        assert.equal(new Set(visibleSlots).size, visibleSlots.length);
        assert.ok(slots.every((slot) => ["away", "center", "left", "right", "deep-left", "deep-right"].includes(slot)));
      }
    }
  }
});

test("exhibition poses and cable terminals stay finite and on the rail", () => {
  for (const width of [320, 699, 700, 1440]) {
    const pose = exhibitionPose("center", width, 480, width >= 700);
    const terminals = cableTerminals(width, pose, 0, 1000);
    assert.equal(terminals.length, 2);
    for (const terminal of terminals) {
      assert.ok(terminal.clamp >= 0 && terminal.clamp <= width);
      assert.ok(Object.values(terminal).every(Number.isFinite));
    }
    assert.ok(pose.frameWidth > 0 && pose.frameHeight > 0 && pose.cable >= 54);
  }
});

test("coverflow advances horizontally and wraps outside the visible row", () => {
  for (const width of [375, 442, 1280]) {
    const wide = width >= 700;
    const positions = Object.fromEntries(["center", "left", "right", "deep-left", "deep-right"]
      .map(slot => [slot, exhibitionPose(slot, width, 520, wide)]));
    for (const count of [3, 4, 5, 8]) {
      const pose = (photo, progress) => coverflowPose(positions, carouselOffset(photo, progress, count), count, wide);
      const path = [count - 1, count - .75, count - .5, count - .25, count];
      const incoming = path.map(progress => pose(0, progress));
      assert.ok(incoming.every((frame, index) => index === 0 || frame.x < incoming[index - 1].x));
      assert.equal(incoming.at(-1).scale, 1);
      assert.equal(incoming[0].yaw, -25);
      assert.equal(incoming.at(-1).pitch, -2);
      assert.ok(incoming[0].z < 0 && incoming.at(-1).z > 0);
      const seam = count / 2;
      assert.ok(pose(0, seam - .001).opacity < .01);
      assert.ok(pose(0, seam + .001).opacity < .01);
    }
  }
});

test("glass shards deterministically tile the photo for center and edge impacts", () => {
  for (const [x, y] of [[50, 50], [2, 2], [98, 3], [5, 94], [96, 97]]) {
    const first = shatterGlass(x, y, 42);
    const second = shatterGlass(x, y, 42);
    assert.deepEqual(first, second);
    assert.ok(first.length > 20);
    const totalArea = first.reduce((sum, shard) => sum + polygonArea(shard.points), 0);
    assert.ok(Math.abs(totalArea - 10_000) < 0.1, `impact ${x},${y} covers ${totalArea}%²`);
    for (const shard of first) {
      assert.ok(shard.points.every(([px, py]) => px >= -1e-8 && px <= 100 + 1e-8 && py >= -1e-8 && py <= 100 + 1e-8));
      assert.ok([shard.x, shard.y, shard.angle].every(Number.isFinite));
    }
  }
});

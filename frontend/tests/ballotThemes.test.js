import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const registry = JSON.parse(readFileSync(new URL("../../backend/Gp3/src/main/resources/ballot-themes.json", import.meta.url)));

function luminance(hex) {
  const [red, green, blue] = hex.slice(1).match(/../g).map((pair) => {
    const channel = Number.parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground, background) {
  const levels = [luminance(foreground), luminance(background)];
  return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
}

test("all ten ballot themes meet text and selection contrast in each visible state", () => {
  assert.equal(new Set(registry.themes.map((theme) => theme.id)).size, 10);
  assert.equal(registry.defaultThemeId, "sky-sunflower");

  for (const { name, colors } of registry.themes) {
    for (const state of ["action", "hover", "pressed"]) {
      assert.ok(contrast(colors["action-text"], colors[state]) >= 4.5, `${name} ${state} label`);
    }
    for (const foreground of ["heading", "body", "muted", "selection"]) {
      for (const background of ["page", "surface", "selected-fill"]) {
        assert.ok(contrast(colors[foreground], colors[background]) >= 4.5, `${name} ${foreground} on ${background}`);
      }
    }
    for (const background of ["selection", "surface", "selected-fill", "page"]) {
      if (background === "selection") {
        assert.ok(contrast(colors.surface, colors[background]) >= 4.5, `${name} home hero`);
      } else {
        assert.ok(contrast(colors.focus, colors[background]) >= 3, `${name} focus ring on ${background}`);
      }
    }
  }
});

test("navbar presets have distinct colors and readable labels in every state", () => {
  const { navbarColors } = registry;
  assert.ok(navbarColors.length >= 25);
  assert.equal(new Set(navbarColors.map((color) => color.id)).size, navbarColors.length);
  const backgrounds = new Set(navbarColors.map((color) => color.background));
  assert.equal(backgrounds.size, navbarColors.length);
  for (const theme of registry.themes) {
    assert.ok(backgrounds.has(theme.colors.page), `${theme.name} background is available for the navbar`);
  }
  for (const color of navbarColors) {
    for (const state of ["background", "hover", "pressed"]) {
      assert.ok(contrast(color.text, color[state]) >= 4.5, `${color.name} ${state} label`);
    }
  }
});

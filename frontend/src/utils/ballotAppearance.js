import { defaultThemeId, themes } from "../../../backend/Gp3/src/main/resources/ballot-themes.json";
import { defaultDecorationId, decorations } from "../../../backend/Gp3/src/main/resources/home-decorations.json";
import apiFetch from "../services/apiFetch";
import { announceUpdate } from "./liveRefresh";

const appearanceUrl = "/api/titles/appearance";
export const APPEARANCE_CHANNEL = "mtu-ballot-appearance";
export const MATCH_BALLOT = "match-ballot";
export const DEFAULT_BALLOT_THEME = themes.find((theme) => theme.id === defaultThemeId);
export const HOME_DECORATIONS = decorations;
export const DEFAULT_HOME_DECORATION = decorations.find((decoration) => decoration.id === defaultDecorationId);
export const DEFAULT_BALLOT_HEADER = {
  title: "MTU Student King & Queen",
  layout: "side-by-side",
  font: "bricolage",
  fontSize: 44,
  logoUrl: null,
};

export async function fetchBallotAppearance(signal) {
  const response = await apiFetch(appearanceUrl, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not load ballot themes. Please try again.");
  return response.json();
}

async function publishAppearance(url, setting) {
  const upload = setting instanceof FormData;
  const response = await apiFetch(url, {
    method: "PUT",
    headers: upload ? undefined : { "Content-Type": "application/json" },
    body: upload ? setting : JSON.stringify(setting),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || "Could not publish the change. Please try again.");
  }
  const appearance = await response.json();
  announceUpdate(APPEARANCE_CHANNEL);
  return appearance;
}

export function publishBallotTheme(themeId) {
  return publishAppearance(appearanceUrl, { themeId });
}

export function publishNavbarColor(colorId) {
  return publishAppearance(`${appearanceUrl}/navbar`, { colorId });
}

export function publishBallotHeader(formData) {
  return publishAppearance(`${appearanceUrl}/header`, formData);
}

export function saveHomeDecoration(decorationId) {
  return publishAppearance(`${appearanceUrl}/home-decoration`, { decorationId });
}

export function getHomeDecoration(id) {
  return decorations.find((decoration) => decoration.id === id) ?? DEFAULT_HOME_DECORATION;
}

export function ballotThemeStyle(theme) {
  return Object.fromEntries(Object.entries(theme.colors).map(([key, color]) => [`--ballot-${key}`, color]));
}

export function navbarColorStyle(color) {
  if (!color?.background) return undefined;
  return {
    "--navbar-preset-background": color.background,
    "--navbar-preset-text": color.text,
    "--navbar-preset-hover": color.hover,
    "--navbar-preset-pressed": color.pressed,
  };
}

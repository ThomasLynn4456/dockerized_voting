import apiFetch from "./apiFetch";
import campusPhoto from "../pages/img/images.jpg";
import { announceUpdate } from "../utils/liveRefresh";

export const WELCOME_CHANNEL = "mtu-welcome-content";
export const DEFAULT_WELCOME_INTRO = "Choose your King, Queen, and other title winners.";
export const DEFAULT_WELCOME_IMAGE = campusPhoto;

async function readWelcome(response) {
  const content = await response.json().catch(() => null);
  if (!response.ok || typeof content?.intro !== "string") {
    throw new Error(content?.message || "Couldn’t load or save the welcome page. Try again.");
  }
  return content;
}

export async function fetchWelcomeContent(signal) {
  return readWelcome(await apiFetch("/api/welcome", { signal, cache: "no-store" }));
}

export async function saveWelcomeContent(formData) {
  const content = await readWelcome(await apiFetch("/api/welcome", { method: "PUT", body: formData }));
  announceUpdate(WELCOME_CHANNEL);
  return content;
}

export function restoreCampusPhoto(event) {
  const image = event.currentTarget;
  if (image.getAttribute("src") !== DEFAULT_WELCOME_IMAGE) image.src = DEFAULT_WELCOME_IMAGE;
}

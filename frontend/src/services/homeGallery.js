import apiFetch from "./apiFetch";
import { announceUpdate } from "../utils/liveRefresh";

const endpoint = "/api/home/gallery";
export const HOME_GALLERY_CHANNEL = "mtu-home-gallery";

export async function fetchHomeGallery(signal) {
  const response = await apiFetch(endpoint, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not load the home gallery.");
  return response.json();
}

export async function publishHomeGallery(original, photos) {
  const body = new FormData();
  const gallery = photos.map(({ src, file, alt }) => ({ src: file ? null : src, alt }));
  body.set("gallery", new Blob([JSON.stringify({ original, photos: gallery })], { type: "application/json" }));
  photos.forEach(({ file }) => { if (file) body.append("photos", file); });
  const response = await apiFetch(endpoint, { method: "PUT", body });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || "Could not publish the gallery. Your changes are still here.");
  }
  const saved = await response.json();
  announceUpdate(HOME_GALLERY_CHANNEL);
  return saved;
}

export default function resolveCandidatePhoto(photo) {
  if (!photo) return "";
  if (/^(https?:|data:)/.test(photo)) return photo;
  const path = photo.replace(/^\/+/, "");
  return path.startsWith("api/") ? `/${path}` : `/api/${path}`;
}

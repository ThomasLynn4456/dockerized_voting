const PHOTO_TYPES = new Map([
  ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"], ["png", "image/png"], ["gif", "image/gif"],
  ["bmp", "image/bmp"], ["webp", "image/webp"], ["avif", "image/avif"], ["heic", "image/heic"], ["heif", "image/heif"],
]);
export const PHOTO_ACCEPT = [...PHOTO_TYPES.keys()].map(extension => "." + extension).join(",");
const PHOTO_MIME_TYPES = new Set([...PHOTO_TYPES.values(), "image/jpg"]);
export const PHOTO_FORMATS = "JPEG, PNG, GIF, BMP, WebP, AVIF, HEIC, or HEIF";
export function isRasterPhoto(file) {
  if (!file.size || /\.svgz?$/i.test(file.name)) return false;
  return PHOTO_MIME_TYPES.has(file.type) ||
    ((!file.type || file.type === "application/octet-stream") && PHOTO_TYPES.has(file.name.split(".").pop().toLowerCase()));
}


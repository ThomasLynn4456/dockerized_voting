const previews = new Map();

export function isHeicReference(source) {
  return /\.(?:heic|heif)(?:[?#]|$)|^data:image\/hei[cf][;,]/i.test(source ?? "");
}

export function hasHeicPreview(source) {
  return previews.has(source);
}

async function convert(source, signal) {
  const [{ heicTo }, response] = await Promise.all([import("heic-to/csp"), fetch(source, { signal })]);
  if (!response.ok) throw new Error("Could not load the photo.");
  const blob = await response.blob();
  signal.throwIfAborted();
  return URL.createObjectURL(await heicTo({ blob, type: "image/jpeg", quality: .9 }));
}

export function acquireHeicPreview(source) {
  let entry = previews.get(source);
  if (!entry) {
    const controller = new AbortController();
    entry = { controller, users: 0, url: convert(source, controller.signal) };
    previews.set(source, entry);
  }
  entry.users += 1;
  return {
    url: entry.url,
    release() {
      entry.users -= 1;
      if (entry.users > 0) return;
      previews.delete(source);
      entry.controller.abort();
      entry.url.then((url) => URL.revokeObjectURL(url), () => {});
    },
  };
}

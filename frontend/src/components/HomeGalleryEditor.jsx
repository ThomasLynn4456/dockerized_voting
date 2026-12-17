import { useEffect, useRef, useState } from "react";
import { fetchHomeGallery, publishHomeGallery } from "../services/homeGallery";
import { isRasterPhoto, PHOTO_ACCEPT, PHOTO_FORMATS } from "../utils/rasterPhotos";
import HomeGalleryImage from "./HomeGalleryImage";
import "./HomeGalleryEditor.css";

export default function HomeGalleryEditor() {
  const [published, setPublished] = useState(null);
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const previews = useRef(new Set());
  const savingRef = useRef(false);

  useEffect(() => {
    const request = new AbortController();
    fetchHomeGallery(request.signal).then((photos) => {
      if (!request.signal.aborted) setPublished(photos);
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message);
    });
    return () => request.abort();
  }, [attempt]);

  useEffect(() => {
    const urls = previews.current;
    return () => { urls.forEach((url) => URL.revokeObjectURL(url)); urls.clear(); };
  }, []);

  if (!published) return (
    <section className="dashboard-workspace-card">
      {error ? <><p role="alert">{error}</p><button type="button" className="secondary-button"
        onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Try again</button></>
        : <p role="status">Loading home gallery…</p>}
    </section>
  );

  const photos = draft ?? published;

  function edit(next) {
    setDraft(next);
    setError("");
    setNotice("");
  }

  function addPhotos(event) {
    const files = [...event.target.files];
    event.target.value = "";
    if (!files.length) return;
    if (files.some((file) => !isRasterPhoto(file))) {
      setError(`Choose a ${PHOTO_FORMATS} photo.`);
      return;
    }
    const added = files.map((file) => {
      const src = URL.createObjectURL(file);
      previews.current.add(src);
      return { src, file, alt: "" };
    });
    edit([...photos, ...added]);
  }

  function release(url) {
    if (previews.current.delete(url)) URL.revokeObjectURL(url);
  }

  function clearDraft() {
    for (const url of previews.current) release(url);
    edit(null);
  }

  function move(index, direction) {
    const next = [...photos];
    const neighbor = index + direction;
    [next[index], next[neighbor]] = [next[neighbor], next[index]];
    edit(next);
  }

  async function save(event) {
    event.preventDefault();
    if (!draft || savingRef.current) return;
    setError("");
    setNotice("");
    savingRef.current = true;
    setSaving(true);
    try {
      setPublished(await publishHomeGallery(published, photos));
      clearDraft();
      setNotice("Home gallery published.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <form className="dashboard-workspace-card home-gallery-editor" aria-label="Home gallery photos" onSubmit={save} aria-busy={saving}>
      <div className="home-gallery-editor-intro">
        <p>The first photo opens the glass gallery on student home. Add more photos for students to switch between.</p>
        <label className="home-gallery-file">Add photos
          <input type="file" aria-label="Add photos" accept={PHOTO_ACCEPT} multiple disabled={saving} onChange={addPhotos} />
        </label>
      </div>

      {photos.length ? <ol className="home-gallery-photo-list">
        {photos.map((photo, index) => (
          <li key={photo.src}>
            <div className="home-gallery-thumb"><HomeGalleryImage src={photo.src} fileName={photo.file?.name} alt="" /></div>
            <label>
              <span>{index === 0 ? "Opening photo" : `Photo ${index + 1}`} <small>· Description (optional)</small></span>
              <input value={photo.alt} maxLength={180} disabled={saving} placeholder="Describe this photo"
                onChange={(event) => edit(photos.map((item) => item === photo ? { ...item, alt: event.target.value } : item))} />
            </label>
            <div className="home-gallery-row-actions">
              <button type="button" className="secondary-button" aria-label={`Move photo ${index + 1} earlier`}
                disabled={index === 0 || saving} onClick={() => move(index, -1)}>↑</button>
              <button type="button" className="secondary-button" aria-label={`Move photo ${index + 1} later`}
                disabled={index === photos.length - 1 || saving} onClick={() => move(index, 1)}>↓</button>
              <button type="button" className="delete-button" aria-label={`Remove photo ${index + 1}`} disabled={saving}
                onClick={() => { release(photo.src); edit(photos.filter((item) => item !== photo)); }}>×</button>
            </div>
          </li>
        ))}
      </ol> : <p>The campus photo is displayed until you publish a gallery.</p>}

      {error && <p className="candidate-form-error" role="alert">{error}</p>}
      {notice && <p className="candidate-form-success" role="status">{notice}</p>}
      <div className="home-gallery-editor-actions">
        <button className="primary-button" type="submit" disabled={saving || !draft}>{saving ? "Publishing…" : "Publish gallery"}</button>
        <button className="secondary-button" type="button" disabled={saving || !draft} onClick={clearDraft}>Discard changes</button>
      </div>
    </form>
  );
}

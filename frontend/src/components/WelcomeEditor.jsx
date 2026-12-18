import PhotoReveal from "./PhotoReveal";
import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_WELCOME_IMAGE, fetchWelcomeContent, saveWelcomeContent,
} from "../services/welcomeContent";
import "./WelcomeEditor.css";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_PHOTO_BYTES = 1_000_000;

export default function WelcomeEditor() {
  const [published, setPublished] = useState(null);
  const [intro, setIntro] = useState("");
  const [photo, setPhoto] = useState(null);
  const [resetImage, setResetImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const fileInput = useRef(null);
  const previewUrl = photo?.url;

  useEffect(() => {
    const controller = new AbortController();
    fetchWelcomeContent(controller.signal)
      .then(content => {
        if (controller.signal.aborted) return;
        setPublished(content);
        setIntro(content.intro);
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setNotice("");
    setError("");
    if (!PHOTO_TYPES.includes(file.type) || file.size === 0 || file.size > MAX_PHOTO_BYTES) {
      setError("Choose a JPEG, PNG, WebP, or AVIF photo up to 1 MB.");
      event.target.value = "";
      return;
    }
    setResetImage(false);
    setPhoto({ file, url: URL.createObjectURL(file) });
  }

  function useDefaultPhoto() {
    setPhoto(null);
    setResetImage(Boolean(published.imageUrl));
    setNotice("");
    setError("");
    fileInput.current.value = "";
  }

  async function publish(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    const body = new FormData();
    body.set("intro", intro);
    if (photo) body.set("image", photo.file);
    if (resetImage) body.set("resetImage", "true");
    try {
      const content = await saveWelcomeContent(body);
      setPublished(content);
      setIntro(content.intro);
      setPhoto(null);
      setResetImage(false);
      if (fileInput.current) fileInput.current.value = "";
      setNotice("Welcome page published.");
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (!published) {
    return (
      <section className="dashboard-workspace-card">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="secondary-button" type="button" onClick={() => {
              setError("");
              setLoadAttempt(attempt => attempt + 1);
            }}>Try again</button>
          </>
        ) : <p role="status">Loading welcome page…</p>}
      </section>
    );
  }

  const image = previewUrl || (!resetImage && published.imageUrl) || DEFAULT_WELCOME_IMAGE;
  const changed = intro !== published.intro || photo || resetImage;
  return (
    <form className="dashboard-workspace-card welcome-editor" onSubmit={publish}
      aria-label="Welcome page content" aria-busy={saving}>
      <div className="welcome-editor-fields">
        <label htmlFor="welcome-editor-intro">Introduction</label>
        <textarea id="welcome-editor-intro" rows={4} maxLength={240} value={intro} disabled={saving}
          onChange={event => { setIntro(event.target.value); setNotice(""); }}
          aria-describedby="welcome-intro-length" />
        <p id="welcome-intro-length">{intro.length} / 240 characters. Leave blank to hide.</p>
        <label htmlFor="welcome-editor-photo">Welcome photo</label>
        <input id="welcome-editor-photo" ref={fileInput} type="file" accept={PHOTO_TYPES.join(",")}
          disabled={saving} onChange={choosePhoto} aria-describedby="welcome-photo-types" />
        <p id="welcome-photo-types">JPEG, PNG, WebP, or AVIF up to 1 MB.</p>
        {image !== DEFAULT_WELCOME_IMAGE && (
          <button className="secondary-button" type="button" onClick={useDefaultPhoto} disabled={saving}>
            Use default photo
          </button>
        )}
      </div>
      <figure className="welcome-editor-preview">
        <figcaption>Photo preview</figcaption>
        <PhotoReveal className="welcome-editor-preview-photo" src={image} fallbackSrc={DEFAULT_WELCOME_IMAGE} alt="Welcome page photo preview" />
      </figure>
      <div className="welcome-editor-actions">
        {error && <p className="candidate-form-error" role="alert">{error}</p>}
        {notice && <p className="candidate-form-success" role="status">{notice}</p>}
        <button className="primary-button" type="submit" disabled={!changed || saving}>
          {saving ? "Publishing…" : "Publish welcome page"}
        </button>
      </div>
    </form>
  );
}

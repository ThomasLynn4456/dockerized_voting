import { useEffect, useRef, useState } from "react";
import { publishBallotHeader } from "../utils/ballotAppearance";

export default function BallotHeaderEditor({ published, publishing, onPublishingChange, onPublished, renderPreview }) {
  const [draft, setDraft] = useState(null);
  const [logo, setLogo] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const logoInput = useRef(null);
  const values = draft ?? published;
  const previewUrl = logo?.url;
  const logoUrl = previewUrl ?? (removeLogo ? null : published.logoUrl);
  const changed = values.title !== published.title || values.layout !== published.layout
    || values.font !== published.font || values.fontSize !== published.fontSize || Boolean(logo) || removeLogo;

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function change(field, value) {
    setDraft(current => ({ ...(current ?? published), [field]: value }));
    setFeedback(null);
  }

  function chooseLogo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size === 0 || file.type === "image/svg+xml" || /\.svgz?$/i.test(file.name)) {
      setFeedback({ error: true, message: "Choose a non-empty raster image. SVG logos are excluded." });
      event.target.value = "";
      return;
    }
    setLogo({ file, url: URL.createObjectURL(file) });
    setRemoveLogo(false);
    setFeedback(null);
  }

  function clearLogo() {
    setLogo(null);
    logoInput.current.value = "";
  }

  function discard() {
    setDraft(null);
    clearLogo();
    setRemoveLogo(false);
    setFeedback(null);
  }

  async function publish(event) {
    event.preventDefault();
    if (!changed || publishing) return;
    const body = new FormData();
    body.set("title", values.title.trim());
    body.set("layout", values.layout);
    body.set("font", values.font);
    body.set("fontSize", String(values.fontSize));
    if (logo) body.set("logo", logo.file);
    if (removeLogo) body.set("removeLogo", "true");

    onPublishingChange(true);
    setFeedback(null);
    try {
      const saved = await publishBallotHeader(body);
      onPublished(saved);
      discard();
      setFeedback({ message: "Ballot header published for students." });
    } catch (error) {
      setFeedback({ error: true, message: error.message || "Could not publish the ballot header." });
    } finally {
      onPublishingChange(false);
    }
  }

  return (
    <form onSubmit={publish} aria-label="Ballot header settings" aria-busy={publishing}>
      <div className="appearance-layout">
        <fieldset className="appearance-header-fields" disabled={publishing}>
          <legend>Header settings</legend>
          <label htmlFor="ballot-header-title">Ballot title</label>
          <input id="ballot-header-title" maxLength={100} value={values.title} required
            onChange={event => change("title", event.target.value)} />
          <label htmlFor="ballot-header-layout">Layout</label>
          <select id="ballot-header-layout" value={values.layout} onChange={event => change("layout", event.target.value)}>
            <option value="side-by-side">Logo beside title</option>
            <option value="centered">Logo above centered title</option>
          </select>
          <label htmlFor="ballot-header-font">Title font</label>
          <select id="ballot-header-font" value={values.font} onChange={event => change("font", event.target.value)}>
            <option value="bricolage">Bricolage Grotesque · Expressive</option>
            <option value="inter">Inter · Clean</option>
            <option value="dm-sans">DM Sans · Soft</option>
            <option value="plus-jakarta">Plus Jakarta Sans · Refined</option>
            <option value="space-grotesk">Space Grotesk · Geometric</option>
            <option value="playfair">Playfair Display · Formal</option>
            <option value="serif">Georgia · Classic</option>
            <option value="trebuchet">Trebuchet MS · Friendly</option>
            <option value="arial">Arial · Familiar</option>
          </select>
          <div className="appearance-header-size">
            <label htmlFor="ballot-header-size">Title size</label>
            <output htmlFor="ballot-header-size">{values.fontSize} px</output>
            <input id="ballot-header-size" type="range" min="24" max="56" value={values.fontSize}
              aria-valuetext={`${values.fontSize} pixels`} onChange={event => change("fontSize", Number(event.target.value))} />
          </div>
          <label htmlFor="ballot-header-logo">Event logo</label>
          <input id="ballot-header-logo" type="file" ref={logoInput} accept="image/*"
            aria-describedby="ballot-logo-types" onChange={chooseLogo} />
          <p id="ballot-logo-types">Use a raster image such as PNG, JPEG, WebP, or GIF. SVG logos are excluded.</p>
          {logoUrl && (
            <button className="secondary-button" type="button" onClick={() => {
              clearLogo();
              setRemoveLogo(Boolean(published.logoUrl));
              setFeedback(null);
            }}>Use placeholder</button>
          )}
        </fieldset>
        {renderPreview({ ...values, logoUrl })}
      </div>

      <div className="appearance-publish">
        <div className="appearance-publish-status">
          {feedback && <p className={feedback.error ? "is-error" : "is-success"} role={feedback.error ? "alert" : "status"}>
            {feedback.message}
          </p>}
          <a className="appearance-preview-link" href="#appearance-preview-heading">View page preview</a>
        </div>
        <div className="appearance-publish-actions">
          <button type="button" className="secondary-button" disabled={!changed || publishing} onClick={discard}>Discard changes</button>
          <button type="submit" className="primary-button" disabled={!changed || publishing || !values.title.trim()}>
            {publishing ? "Publishing…" : "Publish ballot header"}
          </button>
        </div>
      </div>
    </form>
  );
}

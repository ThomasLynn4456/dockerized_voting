import { useContext, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import PhotoReveal from "./PhotoReveal";
import apiFetch from "../services/apiFetch";
import { AdminSessionContext, saveCandidateDraft } from "../utils/adminSession";
import resolveCandidatePhoto from "../utils/candidatePhoto";
import { isRasterPhoto, PHOTO_ACCEPT, PHOTO_FORMATS } from "../utils/rasterPhotos";
import "./CandidateEditor.css";

const matchingGender = (left, right) => String(left).toLowerCase() === String(right).toLowerCase();

function uploadError(response, body) {
  if (response.status === 413) return "The server couldn’t accept an upload this large. Try saving fewer photos at once.";
  if (response.headers.get("content-type")?.includes("application/json")) {
    try {
      const { message, detail } = JSON.parse(body);
      if (message || detail) return message || detail;
    } catch {
      // Fall through to the status message for an unreadable response.
    }
  }
  if (response.status === 400 || response.status === 409) {
    if (response.headers.get("content-type")?.includes("text/plain") && body.trim()) return body;
  }
  return `Couldn’t save the candidate (HTTP ${response.status}). Your changes are still here.`;
}

function PhotoPreview({ photo, alt }) {
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!photo.file) return;
    const url = URL.createObjectURL(photo.file);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [photo.file]);

  return failed
    ? <span className="candidate-editor-preview-message">Preview unavailable</span>
    : <PhotoReveal src={photo.file ? source || undefined : resolveCandidatePhoto(photo.path)}
        alt={alt} onError={() => setFailed(true)} />;
}

function PhotoPicker({ label, multiple = false, onChange, helpId }) {
  return (
    <label className="candidate-editor-picker">
      <span>{label}</span>
      <input type="file" accept={PHOTO_ACCEPT} multiple={multiple} aria-label={label}
        aria-describedby={helpId} onChange={onChange} />
    </label>
  );
}

export default function CandidateEditor({ candidate, candidates, titles, draft, onClose, onCreateTitle, onSaved }) {
  const { email, registerDraft } = useContext(AdminSessionContext);
  const [profile, setProfile] = useState(() => draft?.profile ?? {
    no: String(candidate?.no ?? ""),
    name: candidate?.name ?? "",
    gender: candidate?.gender || "Male",
    age: String(candidate?.age ?? ""),
    major: candidate?.major ?? "",
    talent: candidate?.talent ?? "",
    bio: candidate?.bio ?? "",
  });
  const [mainPhoto, setMainPhoto] = useState(() => draft ? draft.mainPhoto
    : candidate?.photo ? { key: "cover", path: candidate.photo } : null);
  const [gallery, setGallery] = useState(() => draft?.gallery
    ?? (candidate?.gallery ?? []).map((path, index) => ({ key: `saved-${index}`, path })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const photosRef = useRef(null);
  const savingRef = useRef(false);
  const photoSequence = useRef(draft?.photoSequence ?? 0);
  const titleId = useId();
  const photoHelpId = useId();
  const buttonLabel = candidate ? "Save changes" : "Add candidate";
  const keepDraft = useEffectEvent(() => {
    saveCandidateDraft(email, { candidate, draft: { profile, mainPhoto, gallery, photoSequence: photoSequence.current } });
  });

  useEffect(() => registerDraft(() => keepDraft()), [registerDraft]);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function changeField(event) {
    const { name, value } = event.target;
    setProfile(previous => ({ ...previous, [name]: value }));
    setError("");
  }

  function choosePhotos(event, multiple) {
    const files = [...event.target.files];
    event.target.value = "";
    if (!files.length) return;
    if (files.some(file => !isRasterPhoto(file))) {
      setError(`Choose a ${PHOTO_FORMATS} photo. SVG files are excluded.`);
      return;
    }
    setError("");
    const selected = files.map(file => ({ file, key: `upload-${++photoSequence.current}` }));
    if (multiple) setGallery(previous => [...previous, ...selected]);
    else setMainPhoto(selected[0]);
  }

  function movePhoto(index, direction) {
    setGallery(previous => {
      const items = [...previous];
      const target = index + direction;
      [items[index], items[target]] = [items[target], items[index]];
      return items;
    });
  }

  async function save(event) {
    event.preventDefault();
    if (savingRef.current) return;

    const name = profile.name.trim();
    const no = Number(profile.no);
    if (!name || !Number.isInteger(no) || no < 1) {
      setError("Enter a candidate name and a positive candidate number.");
      return;
    }
    if (candidates.some(item => item.id !== candidate?.id && Number(item.no) === no && matchingGender(item.gender, profile.gender))) {
      setError(`Candidate number ${no} is already used in this division.`);
      return;
    }
    const availableTitles = titles.filter(title => matchingGender(title.gender, profile.gender)).map(title => title.name);
    if (availableTitles.length === 0) {
      setError(`Add at least one title for ${profile.gender.toLowerCase()} candidates before saving.`);
      return;
    }

    const payload = {
      no, name, gender: profile.gender, age: Number(profile.age),
      major: profile.major.trim(), talent: profile.talent.trim(), bio: profile.bio.trim(),
      categories: candidate?.titles?.length && matchingGender(candidate.gender, profile.gender) ? candidate.titles : availableTitles,
      photo: candidate?.photo && !mainPhoto ? "" : null,
      votes: Number(candidate?.votes ?? 0),
    };
    const request = new FormData();
    request.set("candidate", new Blob([JSON.stringify(payload)], { type: "application/json" }));
    if (mainPhoto?.file) request.set("photo", mainPhoto.file);

    const original = candidate?.gallery ?? [];
    const order = gallery.map(item => item.path ?? null);
    if (original.length !== order.length || order.some((path, index) => path !== original[index])) {
      request.set("gallery", new Blob([JSON.stringify({ original, order })], { type: "application/json" }));
      for (const image of gallery) {
        if (image.file) request.append("galleryFiles", image.file);
      }
    }

    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await apiFetch(candidate ? `/api/candidates/${candidate.id}` : "/api/candidates", {
        method: candidate ? "PUT" : "POST",
        body: request,
      });
      if (!response.ok) throw new Error(uploadError(response, await response.text()));
      onSaved(candidate ? "Candidate updated." : "Candidate added.");
    } catch (failure) {
      setError(failure.message || "Couldn’t save the candidate. Try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="candidate-editor-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); if (!savingRef.current) onClose(); }}>
      <form className="candidate-editor-form" onSubmit={save} aria-busy={saving}>
        <header className="candidate-editor-header">
          <div>
            <h2 id={titleId}>{candidate ? "Edit candidate" : "Add candidate"}</h2>
            {candidate && <p>{candidate.name}</p>}
          </div>
          <div className="candidate-editor-header-actions">
            <button className="secondary-button candidate-editor-photo-jump" type="button"
              onClick={() => { photosRef.current.scrollIntoView({ block: "start" }); photosRef.current.focus({ preventScroll: true }); }}>
              Photos <span aria-hidden="true">↓</span>
            </button>
            <button className="secondary-button candidate-editor-close" type="button" onClick={onClose}
              disabled={saving} aria-label="Close candidate editor">×</button>
          </div>
        </header>

        <div className="candidate-editor-scroll">
          {titles.length === 0 && (
            <div className="candidate-title-reminder">
              <p>Add a voting title before saving a candidate.</p>
              <button type="button" disabled={saving} onClick={onCreateTitle}>Add title</button>
            </div>
          )}
          <fieldset className="candidate-editor-fields" disabled={saving}>
            <legend className="ballot-sr-only">Candidate profile and photos</legend>
            <section className="candidate-editor-profile">
              <h3>Profile</h3>
              <div className="candidate-editor-grid">
                <label className="candidate-editor-full">Name<input name="name" value={profile.name} onChange={changeField} required /></label>
                <label>Candidate number<input type="number" name="no" min="1" value={profile.no} onChange={changeField} required /></label>
                <label>Division<select name="gender" value={profile.gender} onChange={changeField}>
                  <option value="Male">Boys</option><option value="Female">Girls</option>
                </select></label>
                <label>Age<input type="number" name="age" min="18" max="30" value={profile.age} onChange={changeField} required /></label>
                <label className="candidate-editor-full">Major<input name="major" value={profile.major} onChange={changeField} required /></label>
                <label className="candidate-editor-full">Talent<input name="talent" value={profile.talent} onChange={changeField} required /></label>
                <label className="candidate-editor-full">Bio<textarea name="bio" rows="3" value={profile.bio} onChange={changeField} /></label>
              </div>
            </section>

            <section className="candidate-editor-photos" ref={photosRef} tabIndex={-1} aria-label="Candidate photos">
              <h3>Photos</h3>
              <p id={photoHelpId} className="candidate-editor-formats">{PHOTO_FORMATS}.</p>
              <div className="candidate-editor-cover">
                <div className="candidate-editor-cover-preview">
                  {mainPhoto
                    ? <PhotoPreview key={mainPhoto.key} photo={mainPhoto} alt="Main candidate photo" />
                    : <span className="candidate-editor-preview-message">No main photo</span>}
                </div>
                <div className="candidate-editor-cover-actions">
                  <h4>Main photo</h4>
                  {mainPhoto?.file && <p className="candidate-editor-filename">{mainPhoto.file.name}</p>}
                  <PhotoPicker label={mainPhoto ? "Replace main photo" : "Choose main photo"} helpId={photoHelpId}
                    onChange={event => choosePhotos(event, false)} />
                  {mainPhoto && <button type="button" className="delete-button" onClick={() => setMainPhoto(null)}>Remove main photo</button>}
                </div>
              </div>
              <div className="candidate-editor-gallery-heading">
                <h4>Gallery {gallery.length > 0 && <span>({gallery.length})</span>}</h4>
                <PhotoPicker label="Add gallery photos" helpId={photoHelpId} multiple onChange={event => choosePhotos(event, true)} />
              </div>
              {gallery.length > 0 && (
                <ol className="candidate-editor-gallery">
                  {gallery.map((image, index) => (
                    <li key={image.key}>
                      <div className="candidate-editor-gallery-thumb">
                        <PhotoPreview photo={image} alt={`Gallery photo ${index + 1}`} />
                      </div>
                      <div className="candidate-editor-gallery-label">
                        <strong>Photo {index + 1}</strong>
                        {image.file && <span className="candidate-editor-filename">{image.file.name}</span>}
                      </div>
                      <div className="candidate-editor-gallery-controls">
                        <button type="button" className="secondary-button" aria-label={`Move photo ${index + 1} earlier`}
                          disabled={index === 0} onClick={() => movePhoto(index, -1)}>↑</button>
                        <button type="button" className="secondary-button" aria-label={`Move photo ${index + 1} later`}
                          disabled={index === gallery.length - 1} onClick={() => movePhoto(index, 1)}>↓</button>
                        <button type="button" className="delete-button" aria-label={`Remove gallery photo ${index + 1}`}
                          onClick={() => setGallery(items => items.filter(item => item.key !== image.key))}>×</button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </fieldset>
        </div>

        <footer className="candidate-editor-footer">
          {error && <p className="candidate-editor-error" role="alert">{error}</p>}
          <div className="candidate-editor-footer-actions">
            <button type="button" className="secondary-button" disabled={saving} onClick={onClose}>Cancel</button>
            <button type="submit" className="primary-button" disabled={saving || titles.length === 0}>{saving ? "Saving…" : buttonLabel}</button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}

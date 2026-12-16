import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_BALLOT_HEADER, MATCH_BALLOT, ballotThemeStyle, fetchBallotAppearance, navbarColorStyle, publishBallotTheme, publishNavbarColor,
} from "../utils/ballotAppearance";
import BallotHeaderEditor from "./BallotHeaderEditor";
import StudentBallotView from "./StudentBallotView";
import Navbar from "./Navbar";
import "./BallotAppearance.css";

const sampleCategories = ["King", "Smart", "Mr. Popular"].map((name) => ({ name }));
const sampleCandidates = [
  { id: 1, name: "Aung Min Htet", major: "Civil Engineering", titles: ["King", "Smart", "Mr. Popular"] },
  { id: 2, name: "Sai Khant Nyi Nyi", major: "Electronics and Communication Engineering", titles: ["King", "Smart", "Mr. Popular"] },
  { id: 3, name: "Hein Thant", major: "Architecture", titles: ["Smart", "Mr. Popular"] },
];
const sampleVotes = new Set(["smart"]);
const matchBallotColor = { id: MATCH_BALLOT, name: "Match ballot theme" };

function BallotPreview({ theme, navbarColor, ballotHeader, status, navbarEditor = false }) {
  const [draft, setDraft] = useState(null);
  const [feedback, setFeedback] = useState(null);

  return (
    <section className={navbarEditor ? "appearance-preview appearance-navbar-preview" : "appearance-preview"}
      aria-labelledby="appearance-preview-heading">
      <div className="appearance-preview-heading">
        <h2 id="appearance-preview-heading" tabIndex={-1}>
          {navbarEditor ? "Student page preview" : "Ballot preview"}
        </h2>
        <p>Sample ballot · No votes are recorded here.</p>
      </div>
      <div className="appearance-preview-frame" data-ballot-theme={theme.id} style={ballotThemeStyle(theme)}>
        <div className="appearance-preview-page" tabIndex={navbarEditor ? 0 : undefined}
          role={navbarEditor ? "region" : undefined} aria-label={navbarEditor ? "Sample student ballot" : undefined}>
          <StudentBallotView
            preview
            ballotHeader={ballotHeader}
            status={status}
            categories={sampleCategories}
            votedTitles={sampleVotes}
            candidates={sampleCandidates}
            draft={draft}
            onSelect={(choice) => { setDraft(choice); setFeedback(null); }}
            onSubmit={() => setFeedback({ message: "Preview complete. No vote was recorded." })}
            feedback={feedback}
          />
        </div>
        <Navbar color={navbarColor} preview />
      </div>
    </section>
  );
}

function BallotThemePicker({ themes, published, selected, publishing, onSelect }) {
  return (
    <fieldset className="appearance-picker" disabled={publishing}>
      <legend>Color themes</legend>
      <div className="appearance-picker-grid">
        {themes.map((theme) => {
          const live = theme.id === published.id;
          const previewing = theme.id === selected.id;
          return (
            <label key={theme.id} className="appearance-theme" data-selected={previewing} style={ballotThemeStyle(theme)}>
              <input type="radio" className="ballot-sr-only" name="ballot-appearance" value={theme.id} checked={previewing}
                onChange={() => onSelect(theme.id)} />
              <span className="appearance-theme-top">
                <strong>{theme.name}</strong>
                <span className="appearance-theme-check" aria-hidden="true">{previewing && "✓"}</span>
              </span>
              <span className="appearance-swatches" aria-hidden="true">
                <i style={{ background: "var(--ballot-page)" }} />
                <i style={{ background: "var(--ballot-heading)" }} />
                <i style={{ background: "var(--ballot-selection)" }} />
                <i style={{ background: "var(--ballot-action)" }} />
              </span>
              <span className="appearance-sample-action" aria-hidden="true">Confirm vote</span>
              {live && <span className="appearance-state is-live">Live</span>}
              {previewing && !live && <span className="appearance-state">Selected for preview</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function NavbarColorPicker({ colors, theme, published, selected, publishing, onSelect, ballotHeader, status }) {
  return (
    <div className="appearance-layout appearance-navbar-layout">
      <BallotPreview theme={theme} navbarColor={selected} ballotHeader={ballotHeader} status={status} navbarEditor />
      <fieldset className="appearance-picker" disabled={publishing} style={ballotThemeStyle(theme)}>
        <legend>Navbar colors</legend>
        <div className="appearance-picker-grid">
          {colors.map((color) => {
            const live = color.id === published.id;
            const previewing = color.id === selected.id;
            return (
              <label key={color.id} className="appearance-navbar-color" data-selected={previewing}
                style={navbarColorStyle(color)}>
                <input type="radio" className="ballot-sr-only" name="navbar-color" value={color.id} checked={previewing}
                  onChange={() => onSelect(color.id)} />
                <span className="appearance-navbar-sample">
                  <strong>{color.name}</strong>
                  {previewing && <span aria-hidden="true">✓</span>}
                </span>
                {live && <span className="appearance-state is-live">Live</span>}
                {previewing && !live && <span className="appearance-state">Selected for preview</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

export default function BallotAppearance({ status }) {
  const [appearance, setAppearance] = useState(null);
  const [editor, setEditor] = useState("theme");
  const editingNavbar = editor === "navbar";
  const editingHeader = editor === "header";
  const [themeDraft, setThemeDraft] = useState(null);
  const [navbarDraft, setNavbarDraft] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const saving = useRef(false);

  useEffect(() => {
    let active = true;
    fetchBallotAppearance()
      .then((value) => {
        if (!active) return;
        setAppearance(value);
      })
      .catch(() => {
        if (active) setLoadError("Could not load ballot themes.");
      });
    return () => { active = false; };
  }, [loadAttempt]);

  if (!appearance) {
    return (
      <div className="appearance-panel">
        <p role={loadError ? "alert" : "status"}>{loadError || "Loading ballot themes…"}</p>
        {loadError && <button type="button" className="secondary-button" onClick={() => { setLoadError(""); setLoadAttempt((count) => count + 1); }}>Try again</button>}
      </div>
    );
  }

  const publishedTheme = appearance.themes.find((theme) => theme.id === appearance.activeThemeId);
  const selectedTheme = appearance.themes.find((theme) => theme.id === themeDraft) ?? publishedTheme;
  const navbarColors = [matchBallotColor, ...(appearance.navbarColors ?? [])];
  const publishedColor = navbarColors.find((color) => color.id === appearance.activeNavbarColorId) ?? matchBallotColor;
  const selectedColor = navbarColors.find((color) => color.id === navbarDraft) ?? publishedColor;
  const ballotHeader = appearance.ballotHeader ?? DEFAULT_BALLOT_HEADER;
  const published = editingNavbar ? publishedColor : publishedTheme;
  const selected = editingNavbar ? selectedColor : selectedTheme;
  const setDraft = editingNavbar ? setNavbarDraft : setThemeDraft;
  const hasChanges = selected.id !== published.id;

  function selectDraft(id) {
    setDraft(id === published.id ? null : id);
    setFeedback(null);
  }

  async function handlePublish() {
    if (saving.current || !hasChanges) return;
    saving.current = true;
    setPublishing(true);
    setFeedback(null);
    try {
      const saved = editingNavbar ? await publishNavbarColor(selected.id) : await publishBallotTheme(selected.id);
      setAppearance(saved);
      setDraft(null);
      setFeedback({ message: editingNavbar ? "Navbar color published for students." : "Theme published for students." });
    } catch (error) {
      setFeedback({ error: true, message: error.message || "Could not publish the change." });
    } finally {
      saving.current = false;
      setPublishing(false);
    }
  }

  function switchEditor(next) {
    if (next === editor) return;
    setEditor(next);
    setFeedback(null);
  }

  return (
    <div className="appearance-panel">
      <div className="appearance-editors" role="group" aria-label="Appearance settings">
        <button type="button" className="secondary-button" aria-pressed={editor === "theme"} disabled={publishing}
          onClick={() => switchEditor("theme")}>Ballot theme</button>
        <button type="button" className="secondary-button" aria-pressed={editingNavbar} disabled={publishing}
          onClick={() => switchEditor("navbar")}>Navbar colors</button>
        <button type="button" className="secondary-button" aria-pressed={editingHeader} disabled={publishing}
          onClick={() => switchEditor("header")}>Ballot header</button>
      </div>
      <section className="appearance-live" aria-labelledby="appearance-live-heading">
        <div>
          <h2 id="appearance-live-heading">{editingHeader ? "Published ballot header" : editingNavbar ? "Published navbar color" : "Published theme"}</h2>
          <strong>{editingHeader ? ballotHeader.title : published.name}</strong>
        </div>
        <span className="appearance-state is-live">Live</span>
      </section>

      {editingHeader ? (
        <BallotHeaderEditor published={ballotHeader} publishing={publishing} onPublishingChange={setPublishing}
          onPublished={setAppearance} renderPreview={header => (
            <BallotPreview theme={publishedTheme} navbarColor={publishedColor} ballotHeader={header} status={status} />
          )} />
      ) : editingNavbar ? (
        <NavbarColorPicker colors={navbarColors} theme={publishedTheme} published={publishedColor}
          selected={selectedColor} publishing={publishing} onSelect={selectDraft} ballotHeader={ballotHeader} status={status} />
      ) : (
        <div className="appearance-layout">
          <BallotThemePicker themes={appearance.themes} published={publishedTheme} selected={selectedTheme}
            publishing={publishing} onSelect={selectDraft} />
          <BallotPreview theme={selectedTheme} navbarColor={publishedColor} ballotHeader={ballotHeader} status={status} />
        </div>
      )}

      {!editingHeader && <div className="appearance-publish">
        <div className="appearance-publish-status">
          {feedback ? (
            <p className={feedback.error ? "is-error" : "is-success"} role={feedback.error ? "alert" : "status"}>{feedback.message}</p>
          ) : <p>{hasChanges ? `Previewing ${selected.name}` : "The preview matches what students see."}</p>}
          {editingNavbar && <a className="appearance-preview-link" href="#appearance-preview-heading">View page preview</a>}
        </div>
        <div className="appearance-publish-actions">
          <button type="button" className="secondary-button" disabled={!hasChanges || publishing}
            onClick={() => selectDraft(published.id)}>Discard changes</button>
          <button type="button" className="primary-button" disabled={!hasChanges || publishing} onClick={handlePublish}>
            {publishing ? "Publishing…" : feedback?.error ? "Retry publish" : editingNavbar ? "Publish navbar color" : "Publish theme"}
          </button>
        </div>
      </div>}
    </div>
  );
}

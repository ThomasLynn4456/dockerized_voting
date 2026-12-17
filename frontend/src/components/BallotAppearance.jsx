import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_BALLOT_HEADER, HOME_DECORATIONS, MATCH_BALLOT, ballotThemeStyle, fetchBallotAppearance,
  getHomeDecoration, navbarColorStyle, publishBallotTheme, publishNavbarColor, saveHomeDecoration,
} from "../utils/ballotAppearance";
import BallotHeaderEditor from "./BallotHeaderEditor";
import HomeDecoration from "./HomeDecoration";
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

function HomeDecorationPicker({ selected, publishing, onSelect }) {
  return (
    <div className="appearance-layout appearance-decoration-layout">
      <fieldset className="appearance-room-picker">
        <legend>Exhibition room</legend>
        <p>Furnish Home, sign-in, ballots, and results. About stays plain. Your room choice stays separate from the color theme.</p>
        <div className="appearance-room-options">
          {HOME_DECORATIONS.map(({ id, name }) => <label className="appearance-room-option" key={id} data-selected={id === selected.id}>
            <div className="appearance-room-thumbnail"><HomeDecoration presetId={id} preview />
              <span className="appearance-room-photo" />
            </div>
            <span><input type="radio" name="exhibition-room" value={id} checked={id === selected.id} disabled={publishing}
              onChange={() => onSelect(id)} />{name}</span>
          </label>)}
        </div>
      </fieldset>
      <section className="appearance-decoration-preview" aria-label="Exhibition room preview">
        <p>Selected for preview · {selected.name}</p>
        <div className="appearance-decoration-sample appearance-room-full-preview">
          <HomeDecoration key={selected.id} presetId={selected.id} preview />
          <span className="appearance-room-photo" />
          <div className="appearance-room-preview-copy">Light, held still.<small>MTU Freshers’ Welcome</small></div>
        </div>
        <p>Only saving makes this room visible to students.</p>
      </section>
    </div>
  );
}

export default function BallotAppearance({ status }) {
  const [appearance, setAppearance] = useState(null);
  const [editor, setEditor] = useState("theme");
  const editingNavbar = editor === "navbar";
  const editingHeader = editor === "header";
  const editingDecoration = editor === "decoration";
  const [themeDraft, setThemeDraft] = useState(null);
  const [navbarDraft, setNavbarDraft] = useState(null);
  const [decorationDraft, setDecorationDraft] = useState(null);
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
  const publishedDecoration = getHomeDecoration(appearance.homeDecorationId);
  const selectedDecoration = getHomeDecoration(decorationDraft ?? publishedDecoration.id);
  const ballotHeader = appearance.ballotHeader ?? DEFAULT_BALLOT_HEADER;
  const editors = {
    theme: { published: publishedTheme, selected: selectedTheme, setDraft: setThemeDraft, publish: publishBallotTheme,
      heading: "Published theme", label: "Publish theme", success: "Theme published across the site." },
    navbar: { published: publishedColor, selected: selectedColor, setDraft: setNavbarDraft, publish: publishNavbarColor,
      heading: "Published navbar color", label: "Publish navbar color", success: "Navbar color published for students." },
    decoration: { published: publishedDecoration, selected: selectedDecoration, setDraft: setDecorationDraft, publish: saveHomeDecoration,
      heading: "Published exhibition room", label: "Save room", success: "Exhibition room saved." },
  };
  const { published, selected, setDraft, publish, heading, label, success } = editors[editor] ?? editors.theme;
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
      const saved = await publish(selected.id);
      setAppearance(saved);
      setDraft(null);
      setFeedback({ message: success });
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
        <button type="button" className="secondary-button" aria-pressed={editingDecoration} disabled={publishing}
          onClick={() => switchEditor("decoration")}>Exhibition room</button>
      </div>
      <section className="appearance-live" aria-labelledby="appearance-live-heading">
        <div>
          <h2 id="appearance-live-heading">{editingHeader ? "Published ballot header" : heading}</h2>
          <strong>{editingHeader ? ballotHeader.title : published.name}</strong>
        </div>
        <span className="appearance-state is-live">Live</span>
      </section>

      {editingHeader ? (
        <BallotHeaderEditor published={ballotHeader} publishing={publishing} onPublishingChange={setPublishing}
          onPublished={setAppearance} renderPreview={header => (
            <BallotPreview theme={publishedTheme} navbarColor={publishedColor} ballotHeader={header} status={status} />
          )} />
      ) : editingDecoration ? (
        <HomeDecorationPicker selected={selectedDecoration} publishing={publishing} onSelect={selectDraft} />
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
            {publishing ? (editingDecoration ? "Saving…" : "Publishing…")
              : feedback?.error ? (editingDecoration ? "Retry save" : "Retry publish") : label}
          </button>
        </div>
      </div>}
    </div>
  );
}

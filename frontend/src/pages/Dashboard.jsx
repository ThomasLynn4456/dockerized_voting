import apiFetch from "../services/apiFetch";
import CategoryVoteTables from "../components/CategoryVoteTables";
import CategoryVoteSummary from "../components/CategoryVoteSummary";
import { lazy, Suspense, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AdminSessionContext, clearCandidateDraft, readCandidateDraft } from "../utils/adminSession";
import { buildDashboardResults } from "../utils/dashboardResults";
import brandLogo from "./img/logo1.png";
import DashboardIcon from "../components/DashboardIcon";
import BallotAppearance from "../components/BallotAppearance";
import WelcomeEditor from "../components/WelcomeEditor";
import HomeGalleryEditor from "../components/HomeGalleryEditor";
import VoteWeightEditor from "../components/VoteWeightEditor";
import "./Dashboard.css";
import { fetchVoteWeights } from "../services/voteWeights";
import { saveVotingTime, useVotingSchedule, useVotingCountdown } from "../utils/votingTime";
import { announceBallotCatalogUpdate } from "../utils/useBallotCatalog";
import { useLiveRefresh } from "../utils/liveRefresh";
import CandidateGallery from "../components/CandidateGallery";
import CandidateEditor from "../components/CandidateEditor";
import { VotingStatus } from "../components/VoterLayout";

const API_URL = "/api/candidates";
const TITLES_API_URL = "/api/titles";
const TeacherAccess = lazy(() => import("../components/TeacherAccess"));

function formatLocalDeadline(value) {
    if (!value) return "";
    const date = new Date(value);
    const pad = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Dashboard() {
    const { email } = useContext(AdminSessionContext);
    const [candidates, setCandidates] = useState([]);
    const [candidateSearch, setCandidateSearch] = useState("");
    const [voteRatio, setVoteRatio] = useState(null);
    const [weightError, setWeightError] = useState("");
    const weightRequest = useRef(0);
    const [titles, setTitles] = useState([]);
    const [isTitleDialogOpen, setIsTitleDialogOpen] = useState(false);
    const [newTitle, setNewTitle] = useState({ name: "", gender: "Male" });
    const [candidateEditor, setCandidateEditor] = useState(() => readCandidateDraft(email));
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");
    const [teacherTokenHistory, setTeacherTokenHistory] = useState([]);
    const teacherTokenRequest = useRef(0);
    const [categoryTotals, setCategoryTotals] = useState(null);
    const [voteTotalsError, setVoteTotalsError] = useState(false);
    const [resultLeaders, setResultLeaders] = useState([]);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [deadlineDraft, setDeadlineDraft] = useState(null);
    const [isSavingSchedule, setIsSavingSchedule] = useState(false);
    const { schedule: votingSchedule, scheduleError, refreshSchedule, updateSchedule } = useVotingSchedule();
    const deadlineInput = deadlineDraft ?? formatLocalDeadline(votingSchedule?.deadline);
    const { countdown: timerCountdown, isVotingClosed } = useVotingCountdown(votingSchedule);
    const [activePanel, setActivePanel] = useState(() => candidateEditor ? "candidates" : "overview");

    const refreshVoteTotals = useLiveRefresh(async (signal) => {
        try {
            const response = await apiFetch(`${TITLES_API_URL}/totals`, { cache: "no-store", signal });
            if (!response.ok) throw new Error("Unable to load category vote totals.");
            const totals = await response.json();
            const categories = Object.entries(totals).map(([category, { student, teacher }]) => ({
                category, student, teacher, total: student + teacher,
            }));
            if (!signal.aborted) {
                setCategoryTotals(categories);
                setVoteTotalsError(false);
            }
        } catch {
            if (!signal.aborted || signal.reason?.name === "TimeoutError") setVoteTotalsError(true);
        }
    }, { enabled: activePanel === "overview", interval: 30_000 });

    const loadCandidates = async () => {
        try {
            const response = await apiFetch(API_URL);

            if (!response.ok) {
                throw new Error("Unable to load candidates");
            }

            const data = await response.json();
            setCandidates(data);
        } catch (loadError) {
            setError(loadError.message || "Failed to load candidates.");
        } finally {
            setLoading(false);
        }
    };

    async function loadVoteWeights() {
        const request = ++weightRequest.current;
        setWeightError("");
        try {
            const weights = await fetchVoteWeights();
            if (request === weightRequest.current) setVoteRatio(weights);
        } catch (error) {
            if (request === weightRequest.current) setWeightError(error.message || "Could not load vote weights.");
        }
    }

    function acceptVoteWeights(weights) {
        weightRequest.current += 1;
        setWeightError("");
        setVoteRatio(weights);
    }

    useEffect(() => {
        clearCandidateDraft();
        loadCandidates();
        loadTitles();
        loadPublishedResults();
        loadVoteWeights();
    }, []);

    useEffect(() => {
        if (activePanel === "teachers") loadTeacherTokens();
    }, [activePanel]);

    const handleSaveDeadline = async (customIso = null) => {
        try {
            setIsSavingSchedule(true);
            setError("");
            const targetIso = customIso !== null ? customIso : (deadlineInput ? new Date(deadlineInput).toISOString() : "");
            const res = await saveVotingTime({ deadline: targetIso });
            updateSchedule(res);
            setDeadlineDraft(null);
            setSuccessMessage("Voting schedule saved successfully.");
        } catch (err) {
            setError(err.message || "Could not save voting schedule.");
        } finally {
            setIsSavingSchedule(false);
        }
    };

    const handleCloseVotingNow = async () => {
        const confirmed = window.confirm("Close voting for all students and teachers now?");
        if (!confirmed) return;
        try {
            setIsSavingSchedule(true);
            setError("");
            const res = await saveVotingTime({ closed: true });
            updateSchedule(res);
            setSuccessMessage("Voting has been closed immediately.");
        } catch (err) {
            setError(err.message || "Could not close voting.");
        } finally {
            setIsSavingSchedule(false);
        }
    };

    const handleClearDeadline = async () => {
        try {
            setIsSavingSchedule(true);
            setError("");
            const res = await saveVotingTime({ deadline: "" });
            updateSchedule(res);
            setDeadlineDraft(null);
            setSuccessMessage("Voting deadline removed.");
        } catch (err) {
            setError(err.message || "Could not clear deadline.");
        } finally {
            setIsSavingSchedule(false);
        }
    };

    const handleOpenVoting = async () => {
        try {
            setIsSavingSchedule(true);
            setError("");
            const res = await saveVotingTime({ closed: false });
            updateSchedule(res);
            setSuccessMessage(res.isClosed ? "The deadline has passed. Set a new deadline before opening." : "Voting is open.");
        } catch (err) {
            setError(err.message || "Could not open voting.");
        } finally {
            setIsSavingSchedule(false);
        }
    };

    const handlePresetTime = (minutes) => {
        const target = new Date(Date.now() + (votingSchedule?.serverTimeOffset || 0) + minutes * 60 * 1000);
        setDeadlineDraft(formatLocalDeadline(target));
        handleSaveDeadline(target.toISOString());
    };

    const loadTitles = async () => {
        try {
            const response = await apiFetch(TITLES_API_URL);
            if (!response.ok) throw new Error("Unable to load titles.");
            setTitles(await response.json());
        } catch (loadError) {
            setError(loadError.message || "Unable to load titles.");
        }
    };

    const dashboardSections = useMemo(() => {
        const query = candidateSearch.trim().toLowerCase();
        return ["Male", "Female"].map(gender => ({
            name: gender,
            candidates: candidates.filter(candidate =>
                candidate.gender?.toLowerCase() === gender.toLowerCase()
                && [candidate.name, candidate.no, candidate.major].some(value =>
                    String(value ?? "").toLowerCase().includes(query))
            ),
        }));
    }, [candidates, candidateSearch]);

    const resolveImageUrl = (photoValue) => {
        if (!photoValue) {
            return "";
        }

        if (photoValue.startsWith("http://") || photoValue.startsWith("https://") || photoValue.startsWith("data:")) {
            return photoValue;
        }

        const normalizedPath = photoValue.replace(/^\/+/, "");
        if (normalizedPath.startsWith("api/")) {
            return `/${normalizedPath}`;
        }

        return `/api/${normalizedPath}`;
    };

    const handleAddTitle = async () => {
        const titleName = newTitle.name.trim();

        if (!titleName) {
            setError("Please enter a title name.");
            return;
        }

        if (titles.some((title) => title.name.toLowerCase() === titleName.toLowerCase())) {
            setError("That title already exists.");
            return;
        }

        try {
            const response = await apiFetch(TITLES_API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: titleName, gender: newTitle.gender }),
            });
            const responseText = await response.text();
            if (!response.ok) throw new Error(responseText || "Unable to add title.");
            announceBallotCatalogUpdate();
            setTitles((previous) => [...previous, JSON.parse(responseText)]);
            setNewTitle({ name: "", gender: "Male" });
            setIsTitleDialogOpen(false);
            setError("");
            await loadCandidates();
        } catch (addError) {
            setError(addError.message || "Unable to add title.");
        }
    };

    const handleDeleteTitle = async (title) => {
        const confirmed = window.confirm(`Delete the “${title.name}” title? This may also remove its voting data.`);
        if (!confirmed) {
            return;
        }

        try {
            const response = await apiFetch(`${TITLES_API_URL}/${title.id}`, { method: "DELETE" });
            if (!response.ok) throw new Error("Unable to delete title.");
            announceBallotCatalogUpdate();
            setTitles((previous) => previous.filter((item) => item.id !== title.id));
            await Promise.all([loadCandidates(), loadPublishedResults()]);
        } catch (deleteError) {
            setError(deleteError.message || "Unable to delete title.");
        }
    };

    const loadPublishedResults = async () => {
        try {
            const response = await apiFetch(`${TITLES_API_URL}/result-leaders`);
            if (!response.ok) {
                throw new Error("Unable to load published results.");
            }
            setResultLeaders(await response.json());
        } catch (loadError) {
            setError(loadError.message || "Unable to load published results.");
        }
    };

    const publishResultLeader = async (row) => {
        if (!row.candidateId || !voteRatio) {
            return;
        }

        const endpoint = `${TITLES_API_URL}/${encodeURIComponent(row.title)}/result-leader`;

        try {
            const response = await apiFetch(endpoint, {
                method: "PUT",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    studentWeight: voteRatio.student,
                    teacherWeight: voteRatio.teacher,
                    candidateId: row.candidateId,
                }),
            });
            if (!response.ok) {
                throw new Error(await response.text() || "Unable to update the published result.");
            }
            await loadPublishedResults();
            setSuccessMessage("Weighted title leader published.");
        } catch (publishError) {
            setError(publishError.message || "Unable to update the published result.");
        }
    };

    const removeResultLeader = async (row) => {
        try {
            const response = await apiFetch(`${TITLES_API_URL}/${encodeURIComponent(row.title)}/result-leader`, {
                method: "DELETE",
                credentials: "include",
            });
            if (!response.ok) {
                throw new Error(await response.text() || "Unable to remove the published result.");
            }
            await loadPublishedResults();
            setSuccessMessage("Title result removed.");
        } catch (removeError) {
            setError(removeError.message || "Unable to remove the published result.");
        }
    };

    const loadTeacherTokens = async () => {
        const requestId = ++teacherTokenRequest.current;
        try {
            const response = await apiFetch("/api/teacher/tokens", { credentials: "include" });
            if (!response.ok) throw new Error("Unable to load teacher tokens.");
            const tokens = await response.json();
            if (requestId === teacherTokenRequest.current) setTeacherTokenHistory(tokens);
        } catch (loadError) {
            if (requestId === teacherTokenRequest.current) setError(loadError.message);
        }
    };

    const updateTeacherTokens = change => {
        teacherTokenRequest.current += 1;
        setTeacherTokenHistory(change);
        loadTeacherTokens();
    };

    function openCandidateEditor(candidate = null) {
        setError("");
        setCandidateEditor({ candidate });
    }

    function candidateSaved(message) {
        setCandidateEditor(null);
        setSuccessMessage(message);
        announceBallotCatalogUpdate();
        loadCandidates();
    }

    const handleDelete = async (candidateId) => {
        const candidate = candidates.find((item) => item.id === candidateId);
        const candidateName = candidate?.name || "this candidate";

        const confirmed = window.confirm(`Are you sure you want to delete ${candidateName}? This action cannot be undone.`);
        if (!confirmed) {
            return;
        }

        try {
            const response = await apiFetch(`${API_URL}/${candidateId}`, {
                method: "DELETE",
                credentials: "include",
            });

            if (!response.ok) {
                const responseText = await response.text();
                throw new Error(responseText || `Unable to delete candidate (HTTP ${response.status}).`);
            }
            announceBallotCatalogUpdate();


            await loadCandidates();
            await loadPublishedResults();
            setError("");
            setSuccessMessage(`Candidate number ${candidate?.no ?? ""} was deleted and is available again.`);
        } catch (deleteError) {
            setSuccessMessage("");
            setError(deleteError.message || "Could not delete candidate.");
        }
    };

    const voteTotals = (categoryTotals ?? []).reduce((sum, category) => ({
        student: sum.student + category.student,
        teacher: sum.teacher + category.teacher,
        total: sum.total + category.total,
    }), { student: 0, teacher: 0, total: 0 });
    const { leaders: titleLeaderRows, rankings: allTitleResultRows } = useMemo(
        () => voteRatio ? buildDashboardResults(titles, candidates, resultLeaders, voteRatio) : { leaders: [], rankings: [] },
        [titles, candidates, resultLeaders, voteRatio]
    );

    const refreshDashboard = async () => {
        setIsRefreshing(true);
        setError("");
        try {
            await Promise.all([
                loadCandidates(),
                loadTitles(),
                activePanel === "teachers" && loadTeacherTokens(),
                refreshVoteTotals(),
                loadPublishedResults(),
                refreshSchedule(),
                loadVoteWeights(),
            ]);
        } finally {
            setIsRefreshing(false);
        }
    };

    const panels = [
        ["overview", "Overview"],
        ["appearance", "Appearance"],
        ["welcome", "Welcome page"],
        ["homeGallery", "Home gallery"],
        ["candidates", "Candidates"],
        ["titles", "Election titles"],
        ["schedule", "Voting schedule"],
        ["weights", "Vote weighting"],
        ["teachers", "Teacher access"],
    ];
    const panelLabel = panels.find(([id]) => id === activePanel)[1];

    return (
        <div className="dashboard-page">
            <div className="dashboard-workspace">
                <aside className="dashboard-sidebar" aria-label="Dashboard sections">
                    <div className="dashboard-sidebar-brand">
                        <img src={brandLogo} alt="" />
                        <div><strong>UniVote</strong><small>Election administration</small></div>
                    </div>
                    <nav className="dashboard-nav">
                        {panels.map(([panel, label]) => (
                            <button
                                type="button"
                                key={panel}
                                className={`dashboard-nav-item ${activePanel === panel ? "is-active" : ""}`}
                                onClick={() => setActivePanel(panel)}
                                aria-current={activePanel === panel ? "page" : undefined}
                            >
                                <DashboardIcon panel={panel} />
                                <span>{label}</span>
                                {panel === "candidates" && <small>{candidates.length}</small>}
                                {panel === "titles" && <small>{titles.length}</small>}
                            </button>
                        ))}
                    </nav>
                    <a className="public-results-link" href="/result">View public results <span aria-hidden="true">↗</span></a>
                </aside>

                <main className="dashboard-content">
                    <header className="dashboard-header">
                        <div>
                            <span className="dashboard-context">{new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(new Date())}</span>
                            <h1>{activePanel === "overview" ? "Election overview" : panelLabel}</h1>
                        </div>
                        <div className="dashboard-header-tools">
                            <span className="election-status" data-open={Boolean(votingSchedule && !isVotingClosed)}>
                                {votingSchedule ? (isVotingClosed ? "Voting closed" : "Voting open") : "Schedule unavailable"}
                            </span>
                            {activePanel !== "appearance" && activePanel !== "welcome" && activePanel !== "homeGallery" && (
                                <button type="button" className="secondary-button" onClick={refreshDashboard} disabled={isRefreshing}>
                                    {isRefreshing ? "Refreshing…" : "Refresh"}
                                </button>
                            )}
                        </div>
                    </header>

                    {activePanel === "appearance" && (
                        <BallotAppearance status={<VotingStatus closed={isVotingClosed} countdown={timerCountdown} schedule={votingSchedule} />} />
                    )}
                    {activePanel === "welcome" && <WelcomeEditor />}
                    {activePanel === "homeGallery" && <HomeGalleryEditor />}

                    {activePanel === "overview" && <>
                    <div className="dashboard-overview-grid">
                        <div className="overview-card vote-total"><span>Votes cast</span>
                            <strong>{categoryTotals ? voteTotals.total.toLocaleString() : "—"}</strong>
                            <div className="vote-meter" aria-hidden="true">
                                <i style={{ width: voteTotals.total ? `${voteTotals.student / voteTotals.total * 100}%` : "0%" }} />
                            </div>
                            <small>{categoryTotals
                                ? `${voteTotals.student.toLocaleString()} student · ${voteTotals.teacher.toLocaleString()} teacher`
                                : voteTotalsError ? "Counts unavailable" : "Loading votes…"}</small>
                        </div>
                        {[
                            ["Candidates", candidates.length, "candidates", "Manage candidates"],
                            ["Election titles", titles.length, "titles", "Manage titles"],
                            ["Published winners", resultLeaders.length, null, "View results"],
                        ].map(([label, count, panel, action]) => (
                            <div className="overview-card" key={label}><span>{label}</span><strong>{count}</strong>
                                {panel ? <button type="button" onClick={() => setActivePanel(panel)}>{action} →</button>
                                    : <a href="/result">{action} →</a>}
                            </div>
                        ))}
                    </div>
                    <CategoryVoteSummary categories={categoryTotals} totals={voteTotals}
                        error={voteTotalsError} onRetry={refreshVoteTotals} />
                    <section className="leaderboard-panel">
                        <div className="panel-heading-row">
                            <div>
                                <h2>Candidate rankings by category</h2>
                                <p>Every candidate, ranked by weighted score.</p>
                            </div>
                            {voteRatio && <span className="panel-count">Student {voteRatio.student}% · Teacher {voteRatio.teacher}%</span>}
                        </div>
                        {weightError && <p role="alert">{weightError}</p>}
                        {(voteRatio || !weightError) && <CategoryVoteTables
                            titles={titles}
                            rows={allTitleResultRows}
                            leaders={titleLeaderRows}
                            onPublish={publishResultLeader}
                            onRemove={removeResultLeader}
                            onAddTitle={() => { setActivePanel("titles"); setIsTitleDialogOpen(true); }}
                            loading={loading || !voteRatio}
                        />}
                    </section>
                    </>}

                    {activePanel === "weights" && (
                        <>
                            {weightError && <p className="dashboard-workspace-card" role="alert">{weightError}</p>}
                            {voteRatio ? <VoteWeightEditor weights={voteRatio} onSaved={acceptVoteWeights} />
                                : !weightError && <p className="dashboard-workspace-card" role="status">Loading vote weights…</p>}
                        </>
                    )}

            {activePanel === "schedule" && <div className="voting-schedule-panel">
                <div className="voting-schedule-header">
                    <div>

                        <h2>Voting Deadline & Timer</h2>
                        <p className="dashboard-subtitle" style={{ margin: "4px 0 0" }}>
                            Voting starts closed after a server restart. Set a deadline, then open voting when students and teachers are ready.
                        </p>
                    </div>
                    <div className={`voting-status-badge ${isVotingClosed ? "is-closed" : (votingSchedule?.deadline ? "is-scheduled" : "is-open")}`}>
                        <span className="status-indicator-dot" />
                        {!votingSchedule ? "Schedule unavailable" : isVotingClosed
                            ? "Voting Closed"
                            : (votingSchedule?.deadline
                                ? `Active · Closes in ${timerCountdown?.text || "calculating..."}`
                                : "Open (No Deadline Set)")}
                    </div>
                </div>

                {scheduleError && <p role="status">Could not refresh the voting schedule.</p>}
                <div className="voting-schedule-body">
                    <div className="voting-schedule-controls">
                        <div className="voting-schedule-input-group">
                            <label htmlFor="voting-deadline-picker">
                                Set Closing Date & Time
                            </label>
                            <input
                                id="voting-deadline-picker"
                                type="datetime-local"
                                value={deadlineInput}
                                disabled={isSavingSchedule}
                                onChange={(e) => setDeadlineDraft(e.target.value)}
                                className="voting-deadline-input"
                            />
                        </div>

                        <div className="schedule-preset-buttons">
                            <span className="schedule-preset-label">Quick presets:</span>
                            <button type="button" disabled={isSavingSchedule} className="preset-btn" onClick={() => handlePresetTime(15)}>+15 min</button>
                            <button type="button" disabled={isSavingSchedule} className="preset-btn" onClick={() => handlePresetTime(30)}>+30 min</button>
                            <button type="button" disabled={isSavingSchedule} className="preset-btn" onClick={() => handlePresetTime(60)}>+1 hour</button>
                            <button type="button" disabled={isSavingSchedule} className="preset-btn" onClick={() => handlePresetTime(120)}>+2 hours</button>
                            <button type="button" disabled={isSavingSchedule} className="preset-btn" onClick={() => handlePresetTime(360)}>+6 hours</button>
                            <button type="button" disabled={isSavingSchedule} className="preset-btn" onClick={() => handlePresetTime(1440)}>+24 hours</button>
                        </div>
                    </div>

                    <div className="voting-schedule-actions">
                        <button
                            type="button"
                            className="primary-button"
                            onClick={() => handleSaveDeadline()}
                            disabled={isSavingSchedule || !deadlineInput}
                        >
                            {isSavingSchedule ? "Saving..." : "Save Deadline"}
                        </button>

                        <button
                            type="button"
                            className="delete-button"
                            onClick={handleCloseVotingNow}
                            disabled={isSavingSchedule || !votingSchedule || isVotingClosed}
                            title="Immediately close both ballots"
                        >
                            Close Voting Now
                        </button>

                        {votingSchedule && isVotingClosed && (
                            <button type="button" className="secondary-button" onClick={handleOpenVoting} disabled={isSavingSchedule}>
                                Open Voting
                            </button>
                        )}

                        {votingSchedule?.deadline && (
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={handleClearDeadline}
                                disabled={isSavingSchedule}
                                title="Remove the deadline"
                            >
                                Clear Deadline
                            </button>
                        )}
                    </div>
                </div>
            </div>}

            {activePanel === "teachers" && (
                <Suspense fallback={<p className="empty-section" role="status">Loading teacher access…</p>}>
                    <TeacherAccess tokens={teacherTokenHistory} onTokensChange={updateTeacherTokens} />
                </Suspense>
            )}

            {activePanel === "candidates" && <div className="dashboard-layout">
                <div className="candidate-toolbar">
                    <label>Search candidates<input type="search" value={candidateSearch}
                        placeholder="Name, number or major"
                        onChange={event => setCandidateSearch(event.target.value)} /></label>
                    <button type="button" className="primary-button" onClick={() => openCandidateEditor()}>+ Add candidate</button>
                </div>

                {candidateEditor && (
                    <CandidateEditor candidate={candidateEditor.candidate} draft={candidateEditor.draft} candidates={candidates} titles={titles}
                        onClose={() => setCandidateEditor(null)} onSaved={candidateSaved}
                        onCreateTitle={() => {
                            setCandidateEditor(null);
                            setActivePanel("titles");
                            setIsTitleDialogOpen(true);
                        }} />
                )}

                <div className="sections-panel">
                    {loading ? (
                        <div className="candidate-card loading-card">Loading candidates...</div>
                    ) : (
                        dashboardSections.map((section) => {
                            const sectionName = section.name;
                            const sectionCandidates = section.candidates || [];
                            return (
                                <div className="section-card" key={sectionName}>
                                    <div className="section-header">
                                        <div>
                                            <h2>{sectionName} Candidates</h2>
                                        </div>
                                        <span>{sectionCandidates.length} candidate(s)</span>
                                    </div>

                                    {sectionCandidates.length === 0 ? (
                                        <p className="empty-section">{candidateSearch.trim() ? "No candidates match your search." : "No candidates in this division yet."}</p>
                                    ) : (
                                        <div className="section-list">
                                            {sectionCandidates.map((candidate, idx) => (
                                                <article className="candidate-card dashboard-candidate-card" key={candidate.id}>
                                                    <CandidateGallery candidate={candidate} resolveImageUrl={resolveImageUrl} className="candidate-image-box" />

                                                    <h2 className="candidate-name">{candidate.name}</h2>

                                                    <div className="candidate-info-grid">
                                                        <div className="candidate-info-box"><span>No.</span><strong>{candidate.no || (idx + 1)}</strong></div>
                                                        <div className="candidate-info-box"><span>Age</span><strong>{candidate.age || "-"}</strong></div>
                                                        <div className="candidate-info-box"><span>Major</span><strong>{candidate.major || "-"}</strong></div>
                                                        <div className="candidate-info-box"><span>Talent</span><strong>{candidate.talent || "-"}</strong></div>
                                                    </div>

                                                    {candidate.bio && (
                                                        <p className="candidate-bio-text">{candidate.bio}</p>
                                                    )}

                                                    <div className="candidate-actions">
                                                        <button type="button" className="edit-button" onClick={() => openCandidateEditor(candidate)}>
                                                            Edit
                                                        </button>
                                                        <button type="button" className="delete-button" onClick={() => handleDelete(candidate.id)}>
                                                            Delete
                                                        </button>
                                                    </div>
                                                </article>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>}

            {activePanel === "titles" && <div className="title-category-box dashboard-workspace-card dashboard-titles-view">
                <div className="title-category-header">
                    <div><span>Title categories</span><small>{titles.length} configured</small></div>
                    <button type="button" className="add-title-button" onClick={() => { setIsTitleDialogOpen(true); setError(""); }}>+ Add Title</button>
                </div>
                {titles.length === 0 ? <p className="empty-title-message">No titles added yet.</p> : <div className="title-category-grid">
                    {titles.map((title) => <div key={title.id} className="title-option selected"><div className="title-option-text"><span>{title.name}</span><small>{title.gender}</small></div><button type="button" className="remove-title-button" onClick={() => handleDeleteTitle(title)} aria-label={`Remove ${title.name}`}>×</button></div>)}
                </div>}
                {isTitleDialogOpen && <div className="add-title-form">
                    <label>Title<input type="text" value={newTitle.name} onChange={(event) => setNewTitle((previous) => ({ ...previous, name: event.target.value }))} placeholder="e.g. King" autoFocus /></label>
                    <fieldset><legend>Title gender</legend><label className="gender-choice"><input type="radio" name="titles-view-gender" value="Male" checked={newTitle.gender === "Male"} onChange={(event) => setNewTitle((previous) => ({ ...previous, gender: event.target.value }))} />Male</label><label className="gender-choice"><input type="radio" name="titles-view-gender" value="Female" checked={newTitle.gender === "Female"} onChange={(event) => setNewTitle((previous) => ({ ...previous, gender: event.target.value }))} />Female</label></fieldset>
                    <div className="title-form-actions"><button type="button" className="primary-button" onClick={handleAddTitle}>Add</button><button type="button" className="secondary-button" onClick={() => setIsTitleDialogOpen(false)}>Cancel</button></div>
                </div>}
            </div>}
                </main>
            </div>

            {(error || successMessage) && (
                <div className="dashboard-bottom-notifications" aria-live="polite">
                    {error && (
                        <div className="dashboard-notice error" role="alert">
                            <span>{error}</span>
                            <button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button>
                        </div>
                    )}
                    {successMessage && (
                        <div className="dashboard-notice success" role="status">
                            <span>{successMessage}</span>
                            <button type="button" onClick={() => setSuccessMessage("")} aria-label="Dismiss success message">×</button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default Dashboard;

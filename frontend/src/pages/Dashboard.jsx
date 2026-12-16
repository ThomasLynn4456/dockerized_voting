import apiFetch from "../services/apiFetch";
import CategoryVoteTables from "../components/CategoryVoteTables";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { buildDashboardResults } from "../utils/dashboardResults";
import brandLogo from "./img/logo1.png";
import DashboardIcon from "../components/DashboardIcon";
import BallotAppearance from "../components/BallotAppearance";
import WelcomeEditor from "../components/WelcomeEditor";
import VoteWeightEditor from "../components/VoteWeightEditor";
import "./Dashboard.css";
import { fetchVoteWeights } from "../services/voteWeights";
import { saveVotingTime, useVotingSchedule, useVotingCountdown } from "../utils/votingTime";
import { announceBallotCatalogUpdate } from "../utils/useBallotCatalog";
import CandidateGallery from "../components/CandidateGallery";
import { VotingStatus } from "../components/VoterLayout";

const API_URL = "/api/candidates";
const TITLES_API_URL = "/api/titles";
const TeacherAccess = lazy(() => import("../components/TeacherAccess"));

const PHOTO_TYPES = new Map([
    ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"], ["png", "image/png"], ["gif", "image/gif"],
    ["bmp", "image/bmp"], ["webp", "image/webp"], ["avif", "image/avif"], ["heic", "image/heic"], ["heif", "image/heif"],
]);
const PHOTO_ACCEPT = Array.from(PHOTO_TYPES.keys(), extension => `.${extension}`).join(",");
const PHOTO_MIME_TYPES = new Set([...PHOTO_TYPES.values(), "image/jpg"]);
const PHOTO_TYPE_ERROR = "SVG files are not supported. Choose a JPEG, PNG, GIF, BMP, WebP, AVIF, HEIC, or HEIF photo.";

function candidatePhotoBlob(file) {
    if (/\.svgz?$/i.test(file.name)) return null;
    const type = file.type.toLowerCase();
    if (PHOTO_MIME_TYPES.has(type)) return file;
    if (type && type !== "application/octet-stream") return null;
    const fallback = PHOTO_TYPES.get(file.name.split(".").pop().toLowerCase());
    return fallback ? file.slice(0, file.size, fallback) : null;
}

function formatLocalDeadline(value) {
    if (!value) return "";
    const date = new Date(value);
    const pad = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Dashboard() {
    const [candidates, setCandidates] = useState([]);
    const [candidateSearch, setCandidateSearch] = useState("");
    const [isSavingCandidate, setIsSavingCandidate] = useState(false);
    const [voteRatio, setVoteRatio] = useState(null);
    const [weightError, setWeightError] = useState("");
    const weightRequest = useRef(0);
    const photoInputRef = useRef(null);
    const galleryInputRef = useRef(null);
    const [formData, setFormData] = useState({
        no: "",
        name: "",
        gender: "Male",
        age: "",
        major: "",
        talent: "",
        bio: "",
        photo: "",
    });
    const [titles, setTitles] = useState([]);
    const [isTitleDialogOpen, setIsTitleDialogOpen] = useState(false);
    const [newTitle, setNewTitle] = useState({ name: "", gender: "Male" });
    const [editingId, setEditingId] = useState(null);
    const candidateDialog = useRef(null);
    const [isCandidateModalOpen, setIsCandidateModalOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [candidateFormError, setCandidateFormError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");
    const [selectedFileName, setSelectedFileName] = useState("");
    const [galleryImages, setGalleryImages] = useState([]);
    const [teacherTokenHistory, setTeacherTokenHistory] = useState([]);
    const teacherTokenRequest = useRef(0);
    const [backendVoteTotals, setBackendVoteTotals] = useState({ student: 0, teacher: 0, total: 0 });
    const [resultLeaders, setResultLeaders] = useState([]);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [deadlineDraft, setDeadlineDraft] = useState(null);
    const [isSavingSchedule, setIsSavingSchedule] = useState(false);
    const { schedule: votingSchedule, scheduleError, refreshSchedule, updateSchedule } = useVotingSchedule();
    const deadlineInput = deadlineDraft ?? formatLocalDeadline(votingSchedule?.deadline);
    const { countdown: timerCountdown, isVotingClosed } = useVotingCountdown(votingSchedule);
    const [activePanel, setActivePanel] = useState("overview");

    useEffect(() => {
        if (!isCandidateModalOpen) return;
        const dialog = candidateDialog.current;
        dialog.showModal();
        return () => dialog.close();
    }, [isCandidateModalOpen]);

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
        loadCandidates();
        loadTitles();
        loadVoteSummary();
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

    const loadVoteSummary = async () => {
        try {
            const response = await apiFetch(`${TITLES_API_URL}/summary`);
            if (!response.ok) {
                throw new Error("Unable to load vote summary.");
            }
            const data = await response.json();
            setBackendVoteTotals({
                student: Number(data.student || 0),
                teacher: Number(data.teacher || 0),
                total: Number(data.total || 0),
            });
        } catch (loadError) {
            setError(loadError.message);
        }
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

    const handleChange = (event) => {
        const { name, value } = event.target;
        setCandidateFormError("");
        setFormData((previous) => ({ ...previous, [name]: value }));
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
            await Promise.all([loadCandidates(), loadVoteSummary(), loadPublishedResults()]);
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

    const handlePhotoChange = (event) => {
        const file = event.target.files?.[0];

        if (!file) {
            return;
        }

        const photo = candidatePhotoBlob(file);
        if (!photo) {
            setCandidateFormError(PHOTO_TYPE_ERROR);
            event.target.value = "";
            return;
        }

        setSelectedFileName(file.name);

        const reader = new FileReader();
        reader.onload = () => {
            setCandidateFormError("");
            setFormData((previous) => ({ ...previous, photo: reader.result }));
        };
        reader.onerror = () => {
            setCandidateFormError("Failed to read the selected photo file.");
        };
        reader.readAsDataURL(photo);
    };

    const handleRemoveMainPhoto = () => {
        setSelectedFileName("");
        setFormData((previous) => ({ ...previous, photo: "" }));
        if (photoInputRef.current) {
            photoInputRef.current.value = "";
        }
    };

    const handleGalleryChange = (event) => {
        const files = Array.from(event.target.files || []);
        if (files.length === 0) return;

        const photos = files.map(candidatePhotoBlob);
        if (photos.some(photo => !photo)) {
            setCandidateFormError(PHOTO_TYPE_ERROR);
            event.target.value = "";
            return;
        }

        Promise.all(photos.map((photo) => new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(photo);
        }))).then((newImages) => {
            setCandidateFormError("");
            setGalleryImages((prev) => [...prev, ...newImages]);
        }).catch(() => setCandidateFormError("Failed to read gallery images."));
    };

    const handleRemoveGalleryImage = (indexToRemove) => {
        setGalleryImages((previous) => {
            const next = previous.filter((_, idx) => idx !== indexToRemove);
            if (next.length === 0 && galleryInputRef.current) {
                galleryInputRef.current.value = "";
            }
            return next;
        });
    };

    const handleClearAllGallery = () => {
        setGalleryImages([]);
        if (galleryInputRef.current) {
            galleryInputRef.current.value = "";
        }
    };

    const resetForm = () => {
        setGalleryImages([]);
        setFormData({
            no: "",
            name: "",
            gender: "Male",
            age: "",
            major: "",
            talent: "",
            bio: "",
            photo: "",
        });
        setSelectedFileName("");
        setEditingId(null);
        setIsCandidateModalOpen(false);
        setCandidateFormError("");
        if (photoInputRef.current) {
            photoInputRef.current.value = "";
        }
        if (galleryInputRef.current) {
            galleryInputRef.current.value = "";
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

    const handleSubmit = async (event) => {
        event.preventDefault();

        const candidateName = formData.name.trim();
        const candidateNo = Number(formData.no) || 0;

        if (!candidateName) {
            setCandidateFormError("Candidate name is required.");
            return;
        }

        if (candidateNo < 1) {
            setCandidateFormError("Please enter a candidate number.");
            return;
        }

        const duplicateNumber = candidates.some((candidate) =>
            candidate.id !== editingId
            && Number(candidate.no) === candidateNo
            && String(candidate.gender).toLowerCase() === formData.gender.toLowerCase()
        );
        if (duplicateNumber) {
            setCandidateFormError(`Candidate number ${candidateNo} already exists for ${formData.gender} candidates.`);
            return;
        }

        const categoriesForGender = titles
            .filter((title) => title.gender === formData.gender)
            .map((title) => title.name);

        if (categoriesForGender.length === 0) {
            setCandidateFormError(`Please add at least one ${formData.gender.toLowerCase()} title first.`);
            return;
        }

        if (isSavingCandidate) return;
        setIsSavingCandidate(true);
        let candidateSaved = false;
        try {
            const candidateToEdit = editingId !== null
                ? candidates.find((candidate) => candidate.id === editingId)
                : null;

            const payload = {
                no: candidateNo,
                name: candidateName,
                gender: formData.gender,
                categories: candidateToEdit?.gender === formData.gender && candidateToEdit.titles?.length
                    ? candidateToEdit.titles : categoriesForGender,
                age: Number(formData.age) || 0,
                major: formData.major.trim(),
                talent: formData.talent.trim(),
                bio: formData.bio.trim(),
                photo: formData.photo.trim(),
                votes: candidateToEdit ? Number(candidateToEdit.votes || 0) : 0,
            };

            const requestOptions = {
                method: editingId !== null ? "PUT" : "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify(payload),
            };

            const endpoint = editingId !== null ? `${API_URL}/${editingId}` : API_URL;
            const response = await apiFetch(endpoint, requestOptions);
            const responseText = await response.text();

            if (!response.ok) {
                const action = editingId !== null ? "update" : "add";
                let serverMessage = responseText;
                try {
                    const errorBody = JSON.parse(responseText);
                    serverMessage = errorBody.message || errorBody.error || responseText;
                } catch {
                    // The backend may return a plain-text validation message.
                }
                const message = serverMessage || `Unable to ${action} candidate (HTTP ${response.status}).`;
                throw new Error(message);
            }
            candidateSaved = true;

            if (galleryImages.length > 0) {
                const savedPayload = responseText ? JSON.parse(responseText) : null;
                const savedCandidateId = editingId !== null
                    ? editingId
                    : (Array.isArray(savedPayload) ? savedPayload[0]?.id : savedPayload?.id);
                if (savedCandidateId) {
                    const galleryResponses = await Promise.all(galleryImages.map((image) => apiFetch(`${API_URL}/${savedCandidateId}/images`, {
                        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ image }),
                    })));
                    const failedGalleryResponse = galleryResponses.find((galleryResponse) => !galleryResponse.ok);
                    if (failedGalleryResponse) {
                        const galleryError = await failedGalleryResponse.text();
                        throw new Error(galleryError || `Unable to add gallery image (HTTP ${failedGalleryResponse.status}).`);
                    }
                }
            }

            const successText = editingId !== null ? "Candidate updated successfully." : "Candidate uploaded successfully.";
            setCandidateFormError("");
            setError("");
            await loadCandidates();
            resetForm();
            setSuccessMessage(successText);
        } catch (submitError) {
            console.error("Candidate save failed:", submitError);
            setCandidateFormError(submitError.message || "Something went wrong while saving the candidate.");
        } finally {
            if (candidateSaved) announceBallotCatalogUpdate();
            setIsSavingCandidate(false);
        }
    };

    const handleEdit = (candidate) => {
        setEditingId(candidate.id);
        setFormData({
            no: String(candidate.no ?? ""),
            name: candidate.name,
            gender: candidate.gender || "Male",
            age: String(candidate.age ?? ""),
            major: candidate.major || "",
            talent: candidate.talent || "",
            bio: candidate.bio || "",
            photo: candidate.photo || "",
        });
        setSelectedFileName("");
        setGalleryImages([]);
        setIsCandidateModalOpen(true);
        setCandidateFormError("");
        setError("");
    };

    const handleOpenAddCandidate = () => {
        resetForm();
        setIsCandidateModalOpen(true);
        setCandidateFormError("");
        setError("");
    };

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

            if (editingId === candidateId) {
                resetForm();
            }

            await loadCandidates();
            await loadVoteSummary();
            await loadPublishedResults();
            setError("");
            setSuccessMessage(`Candidate number ${candidate?.no ?? ""} was deleted and is available again.`);
        } catch (deleteError) {
            setSuccessMessage("");
            setError(deleteError.message || "Could not delete candidate.");
        }
    };

    const studentVotes = Number(backendVoteTotals.student || 0);
    const teacherVotes = Number(backendVoteTotals.teacher || 0);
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
                loadVoteSummary(),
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
        ["candidates", "Candidates"],
        ["titles", "Election titles"],
        ["schedule", "Voting schedule"],
        ["weights", "Vote weighting"],
        ["teachers", "Teacher access"],
    ];
    const panelLabel = panels.find(([id]) => id === activePanel)[1];
    const totalVotes = studentVotes + teacherVotes;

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
                            {activePanel !== "appearance" && activePanel !== "welcome" && (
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

                    {activePanel === "overview" && <>
                    <div className="dashboard-overview-grid">
                        <div className="overview-card vote-total"><span>Votes cast</span><strong>{totalVotes.toLocaleString()}</strong>
                            <div className="vote-meter" aria-hidden="true"><i style={{width: totalVotes ? `${studentVotes / totalVotes * 100}%` : "0%"}} /></div>
                            <small>{studentVotes} student · {teacherVotes} teacher</small>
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
                    <section className="leaderboard-panel">
                        <div className="panel-heading-row">
                            <div>
                                <h2>Votes by category</h2>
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
                            <i className="fa-solid fa-clock" aria-hidden="true" />
                            {isSavingSchedule ? "Saving..." : "Save Deadline"}
                        </button>

                        <button
                            type="button"
                            className="delete-button"
                            onClick={handleCloseVotingNow}
                            disabled={isSavingSchedule || !votingSchedule || isVotingClosed}
                            title="Immediately close both ballots"
                        >
                            <i className="fa-solid fa-lock" aria-hidden="true" />
                            Close Voting Now
                        </button>

                        {votingSchedule && isVotingClosed && (
                            <button type="button" className="secondary-button" onClick={handleOpenVoting} disabled={isSavingSchedule}>
                                <i className="fa-solid fa-unlock" aria-hidden="true" />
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
                    <button type="button" className="primary-button" onClick={handleOpenAddCandidate}>+ Add candidate</button>
                </div>

                {isCandidateModalOpen && (
                    <dialog ref={candidateDialog} className="candidate-modal-dialog"
                        aria-labelledby="candidate-modal-title"
                        onCancel={event => { event.preventDefault(); if (!isSavingCandidate) resetForm(); }}
                        onClick={event => {
                            if (isSavingCandidate || event.target !== event.currentTarget) return;
                            const rect = event.currentTarget.getBoundingClientRect();
                            if (event.clientX < rect.left || event.clientX > rect.right ||
                                event.clientY < rect.top || event.clientY > rect.bottom) resetForm();
                        }}>
                            <div className="candidate-modal-header">
                                <h2 id="candidate-modal-title">{editingId !== null ? "Edit Candidate" : "Add Candidate"}</h2>
                                <button type="button" className="candidate-modal-close" disabled={isSavingCandidate} onClick={resetForm} aria-label="Close modal">
                                    ×
                                </button>
                            </div>

                            <form className="candidate-form-modal" onSubmit={handleSubmit}>
                                {titles.length === 0 && editingId === null && (
                                    <div className="candidate-title-reminder" role="alert">
                                        <div>
                                            <strong>Add a title first</strong>
                                            <span>Candidates must belong to at least one election title before they can be added.</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setActivePanel("titles");
                                                setIsTitleDialogOpen(true);
                                                setIsCandidateModalOpen(false);
                                                setError("");
                                            }}
                                        >
                                            Add title
                                        </button>
                                    </div>
                                )}

                                <div className="form-grid">
                                    <label>
                                        No.
                                        <input type="number" name="no" value={formData.no} onChange={handleChange} placeholder="1" min="1" />
                                    </label>

                                    <label>
                                        Name
                                        <input type="text" name="name" value={formData.name} onChange={handleChange} placeholder="Enter candidate name" required />
                                    </label>

                                    <label>
                                        Gender
                                        <select name="gender" value={formData.gender} onChange={handleChange}>
                                            <option value="Male">Male</option>
                                            <option value="Female">Female</option>
                                        </select>
                                    </label>

                                    <label>
                                        Age
                                        <input type="number" name="age" value={formData.age} onChange={handleChange} placeholder="Enter Age" min="18" max="30" required />
                                    </label>

                                    <label>
                                        Major
                                        <input type="text" name="major" value={formData.major} onChange={handleChange} placeholder="Enter Major" required />
                                    </label>

                                    <label>
                                        Talent
                                        <input type="text" name="talent" value={formData.talent} onChange={handleChange} placeholder="Enter Talent" required />
                                    </label>
                                </div>

                                <label>
                                    Bio
                                    <textarea name="bio" value={formData.bio} onChange={handleChange} placeholder="Bio..." rows="3" />
                                </label>

                                <label className="photo-upload">
                                    <span className="photo-upload-title">Candidate photo</span>
                                    <span className="photo-upload-box">
                                        <span className="upload-icon">⇪</span>
                                        <span>{selectedFileName || (formData.photo ? "Change photo" : "Upload candidate photo")}</span>
                                    </span>
                                    <input
                                        ref={photoInputRef}
                                        type="file"
                                        accept={PHOTO_ACCEPT}
                                        onChange={handlePhotoChange}
                                        className="photo-input"
                                    />
                                </label>

                                <label className="photo-upload">
                                    <span className="photo-upload-title">Gallery photos (optional)</span>
                                    <span className="photo-upload-box">
                                        <span className="upload-icon">▧</span>
                                        <span>{galleryImages.length ? `${galleryImages.length} gallery photo(s) selected` : "Add more candidate photos"}</span>
                                    </span>
                                    <input
                                        ref={galleryInputRef}
                                        type="file"
                                        accept={PHOTO_ACCEPT}
                                        multiple
                                        onChange={handleGalleryChange}
                                        className="photo-input"
                                    />
                                </label>

                                {formData.photo && (
                                    <div className="photo-preview-wrap">
                                        <div className="photo-preview-header">
                                            <span className="photo-preview-label">Main Photo Preview</span>
                                            <button
                                                type="button"
                                                className="photo-cancel-button"
                                                onClick={handleRemoveMainPhoto}
                                                title="Remove main photo"
                                            >
                                                <i className="fa-solid fa-trash-can" aria-hidden="true" /> Remove photo
                                            </button>
                                        </div>
                                        <img src={resolveImageUrl(formData.photo)} alt="Selected candidate preview" className="candidate-photo preview-photo" />
                                    </div>
                                )}

                                {galleryImages.length > 0 && (
                                    <div className="gallery-staging-wrap">
                                        <div className="photo-preview-header">
                                            <span className="photo-preview-label">Selected Gallery Photos ({galleryImages.length})</span>
                                            <button
                                                type="button"
                                                className="photo-cancel-button"
                                                onClick={handleClearAllGallery}
                                                title="Remove all gallery photos"
                                            >
                                                <i className="fa-solid fa-trash-can" aria-hidden="true" /> Clear all
                                            </button>
                                        </div>
                                        <div className="gallery-staging-grid">
                                            {galleryImages.map((imageSrc, index) => (
                                                <div key={index} className="gallery-staging-item">
                                                    <img src={imageSrc} alt={`Gallery selection ${index + 1}`} className="gallery-staging-thumb" />
                                                    <button
                                                        type="button"
                                                        className="gallery-staging-remove"
                                                        onClick={() => handleRemoveGalleryImage(index)}
                                                        title="Remove this photo"
                                                        aria-label={`Remove photo ${index + 1}`}
                                                    >
                                                        ×
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="form-actions">
                                    <button type="submit" className="primary-button" disabled={isSavingCandidate || (titles.length === 0 && editingId === null)}>
                                        {editingId !== null ? "Save Changes" : "Add Candidate"}
                                    </button>

                                    <button type="button" className="secondary-button" disabled={isSavingCandidate} onClick={resetForm}>
                                        Cancel
                                    </button>
                                </div>

                                {candidateFormError && (
                                    <div className="candidate-form-error" role="alert">
                                        <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                                        <span>{candidateFormError}</span>
                                        <button type="button" onClick={() => setCandidateFormError("")} aria-label="Dismiss candidate form error">×</button>
                                    </div>
                                )}

                            </form>
                    </dialog>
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
                                                    <div className="candidate-image-box">
                                                        <CandidateGallery candidate={candidate} resolveImageUrl={resolveImageUrl} className="candidate-image" />
                                                        <span className="candidate-number-badge">No. {candidate.no || (idx + 1)}</span>
                                                    </div>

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
                                                        <button type="button" className="edit-button" onClick={() => handleEdit(candidate)}>
                                                            <i className="fa-solid fa-pen-to-square" aria-hidden="true" /> Edit
                                                        </button>
                                                        <button type="button" className="delete-button" onClick={() => handleDelete(candidate.id)}>
                                                            <i className="fa-solid fa-trash-can" aria-hidden="true" /> Delete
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
                            <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                            <span>{error}</span>
                            <button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button>
                        </div>
                    )}
                    {successMessage && (
                        <div className="dashboard-notice success" role="status">
                            <i className="fa-solid fa-circle-check" aria-hidden="true" />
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

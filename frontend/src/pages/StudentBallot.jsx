import apiFetch from "../services/apiFetch";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchCurrentStudent } from "../utils/studentSession";
import { fetchVotingTime, useVotingCountdown } from "../utils/votingTime";
import CandidateGallery from "../components/CandidateGallery";

import "./StudentBallot.css";

import logo from "./img/logo1.png";

const DIVISIONS = {
  male: { label: "Male", heading: "Boy Candidates" },
  female: { label: "Female", heading: "Girl Candidates" },
};

const candidateMatchesDivision = (candidate, division) =>
  candidate.gender?.toLowerCase() === division;

function Sparkles({ burst }) {
  if (!burst) return null;

  const symbols = ["✦", "✧", "⋆", "✶"];

  return (
    <span className="sparkle-layer" aria-hidden="true">
      {Array.from({ length: 10 }, (_, index) => {
        const angle = (Math.PI * 2 * index) / 10;
        const distance = 34 + (index % 3) * 8;
        const style = {
          "--x": `${Math.cos(angle) * distance}px`,
          "--y": `${Math.sin(angle) * distance}px`,
          "--r": `${index * 23 - 55}deg`,
          animationDelay: `${(index % 4) * 18}ms`,
        };

        return (
          <span className="vote-sparkle" style={style} key={index}>
            {symbols[index % symbols.length]}
          </span>
        );
      })}
    </span>
  );
}

function VoteCelebration({ candidateName, category }) {
  return (
    <div className="vote-celebration" role="status" aria-live="polite">
      <div className="celebration-confetti" aria-hidden="true">
        {Array.from({ length: 28 }, (_, index) => (
          <span
            key={index}
            style={{
              "--confetti-x": `${((index * 37) % 100) - 50}px`,
              "--confetti-delay": `${(index % 7) * 45}ms`,
              "--confetti-color": ["#ffd166", "#ff5d8f", "#62d8ff", "#7df59a"][index % 4],
            }}
          />
        ))}
      </div>
      <span className="celebration-emoji" aria-hidden="true">🎉</span>
      <strong>Vote submitted!</strong>
      <span>{candidateName} · {category}</span>
    </div>
  );
}

function StudentBallot({ division }) {
  const navigate = useNavigate();
  const { heading, label } = DIVISIONS[division];
  const [student, setStudent] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activeSparkle, setActiveSparkle] = useState({ key: "", id: 0 });
  const [celebration, setCelebration] = useState(null);
  const [alert, setAlert] = useState({ visible: false, type: "success", message: "" });
  const [votingSchedule, setVotingSchedule] = useState(null);
  const { countdown, isVotingClosed } = useVotingCountdown(votingSchedule);
  const alertTimer = useRef(null);
  const sparkleTimer = useRef(null);
  const celebrationTimer = useRef(null);
  const sparkleCounter = useRef(0);
  const voteInProgress = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadBallot() {
      try {
        const currentStudent = await fetchCurrentStudent();
        if (!active) return;
        if (!currentStudent) {
          navigate("/welcome", { replace: true });
          return;
        }
        setStudent(currentStudent);

        const [candidateResult, scheduleResult] = await Promise.allSettled([
          apiFetch("/api/candidates").then((response) => {
            if (!response.ok) throw new Error("Could not load candidates. Please refresh to try again.");
            return response.json();
          }),
          fetchVotingTime(),
        ]);
        if (!active) return;
        if (candidateResult.status === "rejected") throw candidateResult.reason;
        setCandidates(candidateResult.value.filter((candidate) => candidateMatchesDivision(candidate, division)));
        if (scheduleResult.status === "fulfilled") setVotingSchedule(scheduleResult.value);
      } catch {
        if (active) setLoadError("Could not load the ballot. Please refresh to try again.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadBallot();

    return () => {
      active = false;
      window.clearTimeout(alertTimer.current);
      window.clearTimeout(sparkleTimer.current);
      window.clearTimeout(celebrationTimer.current);
    };
  }, [division, navigate]);

  const votedTitles = new Set(student?.votedTitles?.map((title) => title.toLowerCase()));

  const resolveImageUrl = (photoValue) => {
    if (!photoValue) {
      return logo;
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

  const showAlert = (type, message) => {
    setAlert({ visible: true, type, message });
    window.clearTimeout(alertTimer.current);
    alertTimer.current = window.setTimeout(() => {
      setAlert((prev) => ({ ...prev, visible: false }));
    }, 2600);
  };

  const selectCategory = async (candidate, category) => {
    setAlert({ visible: false, type: "success", message: "" });

    if (isVotingClosed) {
      showAlert("error", "Voting period has ended! You can still browse all candidate information.");
      return;
    }

    const titleName = category;
    if (votedTitles.has(titleName.toLowerCase())) {
      showAlert("error", `You have already voted in title: ${titleName}!`);
      return;
    }

    voteInProgress.current = true;
    setSubmitting(true);
    try {
      const response = await apiFetch(
        `/api/titles/${encodeURIComponent(titleName)}/candidates/${candidate.id}/vote`,
        {
          method: "PUT",
          credentials: "include",
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          navigate("/welcome", { replace: true });
          return;
        }
        if (response.status === 409) {
          setStudent((current) => ({
            ...current,
            votedTitles: [...votedTitles, titleName.toLowerCase()],
          }));
        }
        if (response.status === 403) {
          setVotingSchedule((current) => ({ ...current, isClosed: true }));
        }
        const message = await response.text();
        throw new Error(message || "Voting failed");
      }

      const { hasVoted, votedTitles: savedTitles } = await response.json();
      setStudent((current) => ({ ...current, hasVoted, votedTitles: savedTitles }));

      showAlert("success", `Vote successfully cast for ${candidate.name} in ${category}!`);
      showSparkles(candidate.id, category);
      setCelebration({ candidateId: candidate.id, candidateName: candidate.name, category });
      window.clearTimeout(celebrationTimer.current);
      celebrationTimer.current = window.setTimeout(() => setCelebration(null), 2400);
    } catch (err) {
      showAlert("error", err.message || "Could not save vote");
    } finally {
      voteInProgress.current = false;
      setSubmitting(false);
    }
  };

  const confirmVote = (candidate, category) => {
    if (voteInProgress.current) return;
    const confirmed = window.confirm(
      `Vote for ${candidate.name} in ${category}? You cannot change this vote after submitting.`
    );

    if (confirmed) {
      selectCategory(candidate, category);
    }
  };

  const showSparkles = (candidateId, category) => {
    sparkleCounter.current += 1;

    setActiveSparkle({
      key: candidateId + "-" + category,
      id: sparkleCounter.current,
    });

    window.clearTimeout(sparkleTimer.current);
    sparkleTimer.current = window.setTimeout(() => {
      setActiveSparkle({ key: "", id: sparkleCounter.current });
    }, 850);
  };

  const goBack = () => {
    navigate("/home");
  };

  return (
    <div className="app-container">
      <header className="header">
        <div className="header-logo">
          <img src={logo} className="logo" alt="University logo" />
        </div>

        <div className="header-title">
          <h3>FRESHERS&apos; WELCOME VOTING</h3>
        </div>

        <button className="header-back" type="button" aria-label="Go back" onClick={goBack}>
          <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
      </header>

      <main className="page-content">
        <section className="page-heading">
          <span className="page-kicker">Student ballot · {label} division</span>
          <h1>{heading}</h1>

          <div className="heading-badges-row">
            {student && (
              <div className="student-pill">
                <span className="student-pill-dot" aria-hidden="true" />
                Voting as <strong>{student.phoneNumber}</strong>
              </div>
            )}

            {isVotingClosed ? (
              <div className="voting-time-pill is-closed">
                <i className="fa-solid fa-lock" aria-hidden="true" />
                <span>Voting Closed</span>
              </div>
            ) : votingSchedule?.deadline && countdown && !countdown.expired ? (
              <div className="voting-time-pill is-active">
                <i className="fa-solid fa-clock" aria-hidden="true" />
                <span>Closes in: <strong>{countdown.text}</strong></span>
              </div>
            ) : null}
          </div>

          {alert.visible && (
            <div className={`vote-alert ${alert.type}`} role="alert" aria-live="polite">
              <span className="vote-alert-icon">{alert.type === "success" ? "✓" : "!"}</span>
              <span>{alert.message}</span>
            </div>
          )}
        </section>

        <section className="candidates-grid">
          {loading ? (
            <p className="ballot-status" role="status">Loading candidates…</p>
          ) : loadError ? (
            <p className="ballot-status" role="alert">{loadError}</p>
          ) : candidates.length === 0 ? (
            <p className="ballot-status">No {division} candidates found.</p>
          ) : (
            candidates.map((candidate, idx) => {
              return (
                <article className="candidate-card" key={candidate.id || idx}>
                  {celebration?.candidateId === candidate.id && (
                    <VoteCelebration candidateName={celebration.candidateName} category={celebration.category} />
                  )}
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

                  <div className="single-vote-box" style={{ width: "100%", display: "grid", gap: "10px" }}>
                    {(candidate.titles || []).map((category) => {
                      const sparkleKey = candidate.id + "-" + category;
                      const isSparkling = activeSparkle.key === sparkleKey;
                      const isSelected = votedTitles.has(category.toLowerCase());
                      const buttonText = isSelected
                        ? `VOTED FOR ${category.toUpperCase()}`
                        : isVotingClosed
                          ? `VOTING CLOSED`
                          : `VOTE FOR ${category.toUpperCase()}`;

                      return (
                        <button
                          key={`${candidate.id}-${category}`}
                          type="button"
                          disabled={isSelected || isVotingClosed || submitting}
                          className={`category-tile ${isSelected ? "selected" : ""} ${
                            isSparkling ? "twinkle-pop" : ""
                          } ${isVotingClosed && !isSelected ? "voting-ended-btn" : ""}`}
                          style={{ width: "100%" }}
                          aria-pressed={isSelected}
                          onClick={() => confirmVote(candidate, category)}
                        >
                          {buttonText}
                          {isSparkling && <Sparkles key={activeSparkle.id} burst={true} />}
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}
export default StudentBallot;

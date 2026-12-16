import apiFetch from "../services/apiFetch";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchVoteWeights } from "../services/voteWeights";
import { useSearchParams } from "react-router-dom";
import { ballotThemeStyle } from "../utils/ballotAppearance";
import useViewportReveal from "../utils/useViewportReveal";
import CandidateGallery from "../components/CandidateGallery";
import "./Result.css";

import logo from "./img/logo1.png";

const REFRESH_MS = 5000;
const REVEAL_DELAY_MS = 10000;

function revealRemaining(leader, now) {
  const publishedAt = Date.parse(leader.publishedAt);
  return Number.isFinite(publishedAt) ? Math.max(0, publishedAt + REVEAL_DELAY_MS - now) : 0;
}

function readTitleVotes(candidate, title) {
  return {
    student: Number(candidate.titleStudentVoteCounts?.[title] ?? candidate.titleStudentVoteCounts?.[title.toLowerCase()] ?? 0),
    teacher: Number(candidate.titleTeacherVoteCounts?.[title] ?? candidate.titleTeacherVoteCounts?.[title.toLowerCase()] ?? 0),
  };
}

function buildResultRows(candidates, leaders, candidateId, title, currentWeights) {
  const selectedTitle = title?.toLowerCase();
  const leadersByCandidate = new Map();
  const leadersByTitle = new Map();
  for (const leader of leaders) {
    const id = String(leader.candidateId);
    if (!leadersByCandidate.has(id)) leadersByCandidate.set(id, leader);
    leadersByTitle.set(leader.title.toLowerCase(), leader);
  }

  const displayed = candidates.filter((candidate) => {
    const id = String(candidate.id);
    if (candidateId) return id === candidateId;
    if (selectedTitle) return candidate.titles?.some((name) => name.toLowerCase() === selectedTitle);
    return leadersByCandidate.has(id);
  });

  const totalsByTitle = new Map();
  return displayed.map((candidate) => {
    const leader = leadersByCandidate.get(String(candidate.id));
    const category = title || leader?.title || candidate.category || candidate.titleName || "Candidate";
    if (!totalsByTitle.has(category)) {
      const key = category.toLowerCase();
      const totals = { student: 0, teacher: 0 };
      for (const entry of candidates) {
        if (!entry.titles?.some((name) => name.toLowerCase() === key)) continue;
        const votes = readTitleVotes(entry, category);
        totals.student += votes.student;
        totals.teacher += votes.teacher;
      }
      totalsByTitle.set(category, totals);
    }
    const totals = totalsByTitle.get(category);
    const votes = readTitleVotes(candidate, category);
    const publication = leadersByTitle.get(category.toLowerCase());
    const studentWeight = publication?.studentWeight ?? currentWeights?.student;
    const teacherWeight = publication?.teacherWeight ?? currentWeights?.teacher;
    const percentage = Number.isFinite(studentWeight) && Number.isFinite(teacherWeight)
      ? (totals.student ? votes.student / totals.student * studentWeight : 0)
        + (totals.teacher ? votes.teacher / totals.teacher * teacherWeight : 0)
      : null;
    return { candidate, category, percentage, votes: title || leader ? votes : { student: 0, teacher: 0 } };
  });
}

function WinnerCard({ candidate, category, percentage, votes, number, isCelebrating, resolveImageUrl }) {
  const { ref, revealed, ready, reveal } = useViewportReveal({ preload: true });

  return (
    <article className={`result-winner-card voter-reveal-card${isCelebrating ? " winner-revealed" : ""}`}
      ref={ref} data-revealed={revealed} onFocusCapture={reveal}>
      {isCelebrating && (
        <div className="winner-cheer" aria-hidden="true">
          <span>🎉</span><span>✨</span><span>🎊</span><span>⭐</span><span>✨</span>
        </div>
      )}
      <div className="result-card-heading">
        <span className="result-category">{category}</span>
        <span className="result-winner-badge"><span aria-hidden="true">♛</span> Winner</span>
      </div>
      <div className="result-photo">
        <CandidateGallery candidate={candidate} resolveImageUrl={resolveImageUrl} ready={ready} />
      </div>
      <h2>{candidate.name}</h2>
      <dl className="result-vote-stats">
        <div><dt>No.</dt><dd>{number}</dd></div>
        <div><dt>Student Votes</dt><dd>{votes.student}</dd></div>
        <div><dt>Teacher Votes</dt><dd>{votes.teacher}</dd></div>
      </dl>
      {percentage !== null && (
        <div className="result-score">
          <p>Total vote percentage <strong>{percentage.toFixed(2)}%</strong></p>
          <div className="result-score-track" aria-hidden="true">
            <span style={{ width: `${Math.min(100, percentage)}%` }} />
          </div>
        </div>
      )}
    </article>
  );
}

export default function Result({ theme }) {
  const [searchParams] = useSearchParams();
  const selectedCandidateId = searchParams.get("candidateId");
  const selectedTitle = searchParams.get("title");
  const needsCandidateList = Boolean(selectedCandidateId || selectedTitle);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resultLeaders, setResultLeaders] = useState([]);
  const [voteWeights, setVoteWeights] = useState(null);
  const [pendingLeaders, setPendingLeaders] = useState([]);
  const [revealCountdown, setRevealCountdown] = useState(null);
  const [celebratingTitles, setCelebratingTitles] = useState([]);
  const initializedResults = useRef(false);
  const knownResults = useRef(new Map());
  const celebrationTimer = useRef(null);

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

    if (normalizedPath.startsWith("candidates_images/")) {
      return `/api/${normalizedPath}`;
    }

    return `/api/candidates_images/${normalizedPath}`;
  };

  useEffect(() => {
    const request = new AbortController();
    const { signal } = request;
    const settings = { cache: "no-store", signal };
    let refreshing = false;
    let refreshTimer;

    async function loadResults() {
      const response = await apiFetch("/api/titles/result-leaders", settings);
      if (!response.ok) return;
      const leaders = await response.json();
      if (signal.aborted) return;

      const known = knownResults.current;
      const next = new Map(leaders.map((leader) => [leader.title.toLowerCase(), `${leader.candidateId}:${leader.publishedAt}`]));
      if (!initializedResults.current) {
        const now = Date.now();
        setResultLeaders(leaders.filter((leader) => revealRemaining(leader, now) === 0));
        setPendingLeaders(leaders.filter((leader) => revealRemaining(leader, now) > 0));
        initializedResults.current = true;
      } else {
        const changed = leaders.filter((leader) => {
          const title = leader.title.toLowerCase();
          return known.get(title) !== next.get(title);
        });
        const removed = [...known.keys()].filter((title) => !next.has(title));
        if (removed.length) {
          setResultLeaders((current) => current.filter((leader) => next.has(leader.title.toLowerCase())));
        }
        if (changed.length || removed.length) {
          const changedTitles = new Set(changed.map((leader) => leader.title.toLowerCase()));
          setPendingLeaders((current) => [
            ...current.filter((leader) => {
              const title = leader.title.toLowerCase();
              return next.has(title) && !changedTitles.has(title);
            }),
            ...changed,
          ]);
        }
      }
      knownResults.current = next;
    }

    function reportError(error) {
      if (!signal.aborted) console.error("Failed to fetch voting results:", error);
    }

    async function refresh() {
      if (refreshing || signal.aborted || document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        await Promise.all([
          loadResults().catch(reportError),
          needsCandidateList && fetchVoteWeights(signal).then(weights => {
            if (!signal.aborted) setVoteWeights(weights);
          }).catch(reportError),
        ]);
        if (!signal.aborted && (needsCandidateList || knownResults.current.size > 0)) {
          const response = await apiFetch("/api/candidates", settings);
          if (response.ok) {
            const data = await response.json();
            if (!signal.aborted) setCandidates(data);
          }
        }
      } catch (error) {
        reportError(error);
      } finally {
        refreshing = false;
        if (!signal.aborted) {
          setLoading(false);
          if (document.visibilityState !== "hidden") refreshTimer = window.setTimeout(refresh, REFRESH_MS);
        }
      }
    }

    function updateVisibility() {
      window.clearTimeout(refreshTimer);
      refresh();
    }

    refresh();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      request.abort();
      window.clearTimeout(refreshTimer);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, [needsCandidateList]);

  useEffect(() => () => window.clearTimeout(celebrationTimer.current), []);

  useEffect(() => {
    if (pendingLeaders.length === 0) return;
    let timer;

    function tick() {
      const now = Date.now();
      const ready = pendingLeaders.filter((leader) => revealRemaining(leader, now) === 0);
      if (ready.length > 0) {
        const revealedTitles = ready.map((leader) => leader.title.toLowerCase());
        const revealed = new Set(revealedTitles);
        setResultLeaders((current) => [
          ...current.filter((leader) => !revealed.has(leader.title.toLowerCase())),
          ...ready,
        ]);
        setPendingLeaders((current) => current.filter((leader) => !ready.includes(leader)));
        setCelebratingTitles(revealedTitles);
        window.clearTimeout(celebrationTimer.current);
        celebrationTimer.current = window.setTimeout(() => setCelebratingTitles([]), 3500);
        return;
      }

      const remaining = Math.min(...pendingLeaders.map((leader) => revealRemaining(leader, now)));
      setRevealCountdown(Math.ceil(remaining / 1000));
      timer = window.setTimeout(tick, Math.min(1000, remaining));
    }

    tick();
    return () => window.clearTimeout(timer);
  }, [pendingLeaders]);

  const rows = useMemo(
    () => buildResultRows(candidates, resultLeaders, selectedCandidateId, selectedTitle, voteWeights),
    [candidates, resultLeaders, selectedCandidateId, selectedTitle, voteWeights],
  );

  return (
    <div className="result-page" data-ballot-theme={theme?.id} style={theme ? ballotThemeStyle(theme) : undefined}>
      <main className="result-width result-content">
        {celebratingTitles.length > 0 && (
          <div className="winner-confetti-field" aria-hidden="true">
            {Array.from({ length: 14 }, (_, index) => (
              <span key={index} style={{ "--confetti-slot": index, "--confetti-step": index % 6 }} />
            ))}
          </div>
        )}

        <section className="result-hero voter-intro-text">
          <div className="result-live-status">
            <span className="result-live-dot" aria-hidden="true" />
            <span>Live results</span>
          </div>
          <h1>Voting Results</h1>
          <p>Published winners and vote breakdowns.</p>
        </section>

        {revealCountdown !== null && pendingLeaders.length > 0 && (
          <section className="winner-countdown" role="timer" aria-live="polite">
            <span className="winner-countdown-kicker">Winner reveal</span>
            <strong key={revealCountdown}>{revealCountdown}</strong>
            <span>Revealing {pendingLeaders.map((leader) => leader.title).join(", ")} winner{pendingLeaders.length > 1 ? "s" : ""}</span>
          </section>
        )}

        {loading ? (
          <p className="result-status" role="status">Loading results…</p>
        ) : rows.length === 0 ? (
          pendingLeaders.length === 0 && (
            <p className="result-status" role="status">
              {selectedTitle || selectedCandidateId ? "No results available for this selection." : "No winners have been published yet."}
            </p>
          )
        ) : (
          <section className="result-winners" aria-label="Voting results">
            {rows.map((row, index) => (
              <WinnerCard key={`${row.candidate.id || index}-${row.category}`} {...row}
                number={row.candidate.no || row.candidate.number || index + 1}
                isCelebrating={celebratingTitles.includes(row.category.toLowerCase())}
                resolveImageUrl={resolveImageUrl} />
            ))}
          </section>
        )}
      </main>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import apiFetch from "../services/apiFetch";
import { fetchCurrentStudent } from "../utils/studentSession";
import { useVotingSchedule, useVotingCountdown } from "../utils/votingTime";
import useBallotCatalog from "../utils/useBallotCatalog";
import { ballotThemeStyle } from "../utils/ballotAppearance";
import StudentBallotView from "../components/StudentBallotView";
import { VotingStatus } from "../components/VoterLayout";
import "./VoterPages.css";

function titleKeys(titles) {
  return new Set((titles || []).map((title) => title.toLowerCase()));
}

export default function StudentBallot({ division, theme, ballotHeader, themeError, retryTheme }) {
  const navigate = useNavigate();
  const [verified, setVerified] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [votedTitles, setVotedTitles] = useState([]);
  const [draft, setDraft] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const { catalog, catalogError, refreshCatalog } = useBallotCatalog(verified);
  const { schedule, updateSchedule } = useVotingSchedule(verified);
  const { countdown, isVotingClosed } = useVotingCountdown(schedule);
  const voteInProgress = useRef(false);

  const ballot = useMemo(() => {
    if (!catalog) return null;
    const { titles, candidates } = catalog;
    const categories = titles.filter((title) => title.gender?.toLowerCase() === division);
    const divisionCandidates = candidates
      .filter((candidate) => candidate.gender?.toLowerCase() === division)
      .map((candidate) => {
        const assigned = titleKeys(candidate.titles?.length ? candidate.titles : [candidate.category].filter(Boolean));
        return {
          ...candidate,
          titles: categories.filter((title) => assigned.has(title.name.toLowerCase())).map((title) => title.name),
        };
      });
    return { titles, categories, candidates: divisionCandidates };
  }, [catalog, division]);

  useEffect(() => {
    let active = true;

    async function loadBallot() {
      try {
        const student = await fetchCurrentStudent();
        if (!active) return;
        if (!student) {
          navigate("/welcome", { replace: true });
          return;
        }

        setVotedTitles(student.votedTitles ?? []);
        setVerified(true);
      } catch {
        if (active) setLoadError("Could not load your ballot. Please try again.");
      }
    }

    loadBallot();
    return () => { active = false; };
  }, [loadAttempt, navigate]);

  const completed = titleKeys(votedTitles);

  async function submitVote() {
    if (!draft || !schedule || isVotingClosed || voteInProgress.current) return;
    const { candidateId, title } = draft;
    const titleKey = title.toLowerCase();
    const candidate = ballot.candidates.find((item) => item.id === candidateId);
    if (!candidate?.titles.includes(title) || completed.has(titleKey)) return;

    voteInProgress.current = true;
    setSubmitting(true);
    setFeedback(null);
    try {
      const response = await apiFetch(
        `/api/titles/${encodeURIComponent(title)}/candidates/${candidate.id}/vote`,
        { method: "PUT" }
      );
      if (!response.ok) {
        if (response.status === 401) {
          navigate("/welcome", { replace: true });
          return;
        }
        const message = await response.text();
        if (response.status === 409) {
          const student = await fetchCurrentStudent().catch(() => null);
          if (student) {
            setVotedTitles(student.votedTitles ?? []);
            if (titleKeys(student.votedTitles).has(titleKey)) {
              setDraft(null);
            }
          }
        }
        if (response.status === 403 && message === "Voting is closed.") {
          updateSchedule((current) => ({ ...current, isClosed: true }));
        }
        throw new Error(message.startsWith("{") ? "Could not save your vote. Please try again." : message || "Could not save your vote.");
      }

      const saved = await response.json();
      setVotedTitles(saved.votedTitles);
      setDraft(null);
      setFeedback({ message: `Your vote for ${candidate.name} for ${title} was saved.` });
    } catch (error) {
      setFeedback({ error: true, message: error instanceof TypeError ? "Could not reach the voting server. Please try again." : error.message || "Could not save your vote." });
    } finally {
      voteInProgress.current = false;
      setSubmitting(false);
    }
  }

  if (!ballot || !theme) {
    const message = loadError || catalogError || (themeError && !theme ? "Could not load the ballot theme." : "");
    function retry() {
      if (loadError) {
        setLoadError("");
        setLoadAttempt((count) => count + 1);
      }
      if (!ballot && verified) refreshCatalog();
      if (!theme) retryTheme();
    }

    return (
      <div className="voter-page">
        <main className="voter-width voter-main">
          <p className="voter-empty" role={message ? "alert" : "status"}>{message || "Loading your ballot…"}</p>
          {message && <button type="button" className="voter-button" onClick={retry}>Try again</button>}
        </main>
      </div>
    );
  }

  const allCompleted = ballot.categories.length > 0
    && ballot.categories.every((title) => completed.has(title.name.toLowerCase()));
  const otherDivision = division === "male" ? "female" : "male";
  const otherHasUnvoted = ballot.titles.some((title) => title.gender?.toLowerCase() === otherDivision && !completed.has(title.name.toLowerCase()));
  const nextAction = schedule && !isVotingClosed && allCompleted && otherHasUnvoted && (
    <Link className="ballot-next" to={division === "male" ? "/girl" : "/boy"}>View the other ballot <span aria-hidden="true">→</span></Link>
  );

  return (
    <div className="voter-page student-ballot-page" data-ballot-theme={theme.id} style={ballotThemeStyle(theme)}>
      <main>
        <StudentBallotView
          ballotHeader={ballotHeader}
          categories={ballot.categories}
          votedTitles={completed}
          candidates={ballot.candidates}
          draft={draft}
          onSelect={(choice) => { setDraft(choice); setFeedback(null); }}
          onSubmit={submitVote}
          submitting={submitting}
          closed={!schedule || isVotingClosed}
          feedback={feedback}
          nextAction={nextAction}
          status={<VotingStatus closed={isVotingClosed} countdown={countdown} schedule={schedule} />}
        />
      </main>
    </div>
  );
}

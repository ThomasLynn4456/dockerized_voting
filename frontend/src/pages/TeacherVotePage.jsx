import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import apiFetch from "../services/apiFetch";
import BallotCandidate from "../components/BallotCandidate";
import LineReveal from "../components/LineReveal";
import ProgressiveCardGrid from "../components/ProgressiveCardGrid";
import { VoterDialog, VotingStatus } from "../components/VoterLayout";
import { useVotingSchedule, useVotingCountdown } from "../utils/votingTime";
import useBallotCatalog from "../utils/useBallotCatalog";
import "./VoterPages.css";

const divisions = [
  { value: "male", label: "Boy candidates" },
  { value: "female", label: "Girl candidates" },
];

function TeacherBallot({ token }) {
  const [verified, setVerified] = useState(false);
  const [verificationError, setVerificationError] = useState(token ? "" : "Scan the teacher QR code to open your ballot.");
  const { catalog, catalogError, refreshCatalog } = useBallotCatalog(verified);
  const { schedule, updateSchedule } = useVotingSchedule(verified);
  const { countdown, isVotingClosed } = useVotingCountdown(schedule);
  const error = verificationError || (!catalog ? catalogError : "");
  const loading = Boolean(token) && !catalog && !error;
  const canVote = Boolean(schedule) && !isVotingClosed;
  const [division, setDivision] = useState("male");
  const [votedTitles, setVotedTitles] = useState([]);
  const [choice, setChoice] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const voteInProgress = useRef(false);

  useEffect(() => {
    if (!token) return;
    let active = true;

    async function initializeVoting() {
      try {
        const response = await apiFetch("/api/teacher/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        if (!response.ok) {
          throw new Error((await response.text()) || "This teacher pass is invalid or expired. Scan a valid teacher QR code.");
        }
        const verification = await response.json();
        if (!active) return;

        setVotedTitles(verification.votedTitles ?? []);
        setVerified(true);
      } catch (failure) {
        if (active) setVerificationError(failure.message || "Could not verify the teacher pass. Please try again.");
      }
    }

    initializeVoting();
    return () => { active = false; };
  }, [token]);

  const visibleTitles = catalog?.titles.filter((title) => title.gender?.toLowerCase() === division) ?? [];
  const visibleCandidates = catalog?.candidates.filter((candidate) => candidate.gender?.toLowerCase() === division) ?? [];
  const completedTitles = new Set(votedTitles.map((title) => title.toLowerCase()));

  async function submitVote() {
    if (!choice || !canVote || voteInProgress.current) return;

    const { candidate, title } = choice;
    const titleKey = title.toLowerCase();
    voteInProgress.current = true;
    setSubmitting(true);
    setFeedback(null);
    try {
      const response = await apiFetch(
        `/api/titles/teacher/${encodeURIComponent(title)}/candidates/${candidate.id}/vote`,
        { method: "PUT" }
      );
      if (!response.ok) {
        const message = await response.text();
        if (response.status === 403 && message === "Voting is closed.") {
          updateSchedule((current) => ({ ...current, isClosed: true }));
        }
        if (response.status === 409) {
          setVotedTitles((current) => [...current, titleKey]);
        }
        throw new Error(message || "Could not save your vote.");
      }

      const saved = await response.json();
      setVotedTitles(saved.votedTitles ?? [...votedTitles, titleKey]);
      setFeedback({ message: `Your vote for ${candidate.name} for ${title} was saved.` });
    } catch (failure) {
      setFeedback({ error: true, message: failure.message || "Could not save your vote." });
    } finally {
      voteInProgress.current = false;
      setSubmitting(false);
      setChoice(null);
    }
  }

  return (
    <div className="voter-page">
      <main className="voter-width voter-main">
        <section className="voter-intro">
          <div>
            <LineReveal as="h1">Teacher ballot</LineReveal>
            {!error && !loading && (
              <LineReveal as="p" delay={85} direction="right">{canVote ? "Choose a division and cast one vote per title." : "You can still browse candidate profiles and photos."}</LineReveal>
            )}
          </div>
          {!error && !loading && <VotingStatus closed={isVotingClosed} countdown={countdown} schedule={schedule} />}
        </section>
        {loading ? <p className="voter-empty" role="status">Checking your teacher pass…</p>
          : error ? (
            <div className="voter-empty">
              <p role="alert">{error}</p>
              {verified && <button type="button" className="voter-button" onClick={refreshCatalog}>Try again</button>}
            </div>
          )
          : (
            <section className="voter-ballot" aria-labelledby="teacher-candidates-heading">
              <div className="voter-division-switch" role="group" aria-label="Candidate division">
                {divisions.map(({ value, label }) => (
                  <button key={value} type="button" aria-pressed={division === value} onClick={() => setDivision(value)}>{label}</button>
                ))}
              </div>
              <div className="voter-section-heading">
                <h2 id="teacher-candidates-heading">Candidates</h2>
                <span>{visibleCandidates.length} {visibleCandidates.length === 1 ? "candidate" : "candidates"}</span>
              </div>
              {feedback && <p className={`voter-feedback ${feedback.error ? "is-error" : ""}`} role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
              {visibleCandidates.length ? (
                <ProgressiveCardGrid as="div" key={division} className="voter-candidate-grid" items={visibleCandidates}
                  moreLabel="Show more candidates" renderCard={(candidate, index) => (
                    <BallotCandidate
                      key={candidate.id}
                      candidate={candidate}
                      number={candidate.no || index + 1}
                      titles={visibleTitles
                        .filter((title) => candidate.category === title.name || candidate.titles?.includes(title.name))
                        .map((title) => title.name)}
                      votedTitles={completedTitles}
                      closed={!canVote}
                      submitting={submitting}
                      onChoose={setChoice}
                    />
                  )} />
              ) : <p className="voter-empty">No candidates have been added to this ballot yet.</p>}
            </section>
          )}
      </main>
      {choice && (
        <VoterDialog
          title="Confirm your vote"
          confirmLabel={submitting ? "Saving vote…" : "Submit vote"}
          onClose={() => setChoice(null)}
          onConfirm={submitVote}
          busy={submitting}
          confirmDisabled={!canVote}
          error={isVotingClosed ? "Voting is closed." : ""}
        >
          Vote for <strong>{choice.candidate.name}</strong> for <strong>{choice.title}</strong>? Your choice is final once submitted.
        </VoterDialog>
      )}
    </div>
  );
}

export default function TeacherVotePage() {
  const { search } = useLocation();
  const token = new URLSearchParams(search).get("token");
  return <TeacherBallot key={token} token={token} />;
}

import { memo, useId, useLayoutEffect, useRef } from "react";
import CandidateGallery from "./CandidateGallery";
import CandidateProfile from "./CandidateProfile";
import BallotHeader from "./BallotHeader";
import LineReveal from "./LineReveal";
import ProgressiveCardGrid from "./ProgressiveCardGrid";
import resolveCandidatePhoto from "../utils/candidatePhoto";
import useNearViewport from "../utils/useNearViewport";
import "./StudentBallotView.css";

const CandidateOption = memo(function CandidateOption({ candidate, number, draft, votedTitles, closed, submitting, onSelect, preview }) {
  const nameId = useId();
  const { ref, ready, load, entry } = useNearViewport({ eager: preview, preload: Boolean(candidate.photo || candidate.gallery?.length) });
  const selectedTitle = draft?.candidateId === candidate.id ? draft.title : null;
  return (
    <article className="ballot-option" aria-labelledby={nameId} tabIndex={-1} data-selected={Boolean(selectedTitle)}
      ref={ref} onFocusCapture={load} data-card-entry={entry}>
      <CandidateGallery candidate={candidate} resolveImageUrl={resolveCandidatePhoto} className="ballot-card-photo" ready={ready} />
      <div className="ballot-card-body">
        <CandidateProfile candidate={candidate} number={number} nameId={nameId} animateName={!preview} />
        {candidate.titles.length > 0 ? (
          <div className="ballot-option-actions" role="group" aria-label={`Categories for ${candidate.name}`}>
            {candidate.titles.map((title) => {
              const voted = votedTitles.has(title.toLowerCase());
              const selected = title === selectedTitle;
              const state = voted ? "Already voted" : closed ? "Closed" : selected ? "Selected" : "";
              return (
                <button
                  key={title}
                  className="ballot-option-action"
                  type="button"
                  aria-pressed={voted || closed ? undefined : selected}
                  aria-label={`Vote for ${candidate.name} for ${title}${voted || closed ? `, ${state}` : ""}`}
                  disabled={voted || closed || submitting}
                  data-voted={voted}
                  onClick={() => onSelect(selected ? null : { candidateId: candidate.id, title })}
                >
                  <span>{voted || closed ? title : `Vote for ${title}`}</span>
                  {state ? <small>{voted && <span aria-hidden="true">✓ </span>}{state}</small>
                    : <span aria-hidden="true">→</span>}
                </button>
              );
            })}
          </div>
        ) : <p className="ballot-option-note">No voting categories assigned.</p>}
      </div>
    </article>
  );
});

function VoteConfirmation({ choice, submitting, feedback, onSubmit, barRef }) {
  return (
    <div className="ballot-confirmation" ref={barRef}>
      {feedback?.error && <p className="ballot-message is-error" role="alert">{feedback.message}</p>}
      <div className="ballot-confirm-row">
        <div className="ballot-selection-summary" aria-live="polite">
          {choice ? <><span>{choice.title}</span><strong>{choice.name}</strong></>
            : <span>Choose a category on a candidate card to continue.</span>}
        </div>
        <button className="ballot-action" type="button" disabled={!choice || submitting} onClick={onSubmit}>
          {submitting ? "Submitting…" : "Confirm vote"}
        </button>
      </div>
    </div>
  );
}

export default function StudentBallotView({
  categories, votedTitles, candidates, draft, onSelect, onSubmit,
  submitting = false, closed = false, feedback, status, nextAction, ballotHeader, preview = false,
}) {
  const candidatesHeading = useId();
  const formRef = useRef(null);
  const barRef = useRef(null);
  const feedbackRef = useRef(null);
  const CandidatesHeading = preview ? "h4" : "h2";
  const allCompleted = categories.length > 0 && categories.every((title) => votedTitles.has(title.name.toLowerCase()));
  const canConfirm = !closed && candidates.some((candidate) => candidate.titles.some((title) => !votedTitles.has(title.toLowerCase())));
  const candidate = draft && candidates.find((item) => item.id === draft.candidateId);
  const activeDraft = draft && candidate?.titles.includes(draft.title) && !closed
    && !votedTitles.has(draft.title.toLowerCase()) ? draft : null;

  useLayoutEffect(() => {
    if (preview || !canConfirm) return;
    const element = barRef.current;
    const form = formRef.current;
    const update = () => form.style.setProperty("--ballot-confirm-height", `${element.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      form.style.removeProperty("--ballot-confirm-height");
    };
  }, [preview, canConfirm]);

  useLayoutEffect(() => {
    if (!preview && feedback && (!feedback.error || !canConfirm)) feedbackRef.current?.focus();
  }, [preview, canConfirm, feedback]);

  return (
    <div className={`ballot-view ${preview ? "ballot-preview" : "ballot-live"}`}>
      <div className="ballot-inner" ref={formRef} data-confirm={canConfirm}>
        <BallotHeader settings={ballotHeader} status={status} preview={preview} />

        <div className="ballot-section-heading">
          <LineReveal as={CandidatesHeading} id={candidatesHeading} enabled={!preview}>Candidates</LineReveal>
          <LineReveal as="p" delay={85} enabled={!preview} direction="right">
            {allCompleted ? "You’ve voted in all categories on this ballot." : !canConfirm
              ? "You can still browse candidates." : "Choose a category on a candidate’s card, then confirm your vote."}
          </LineReveal>
        </div>

        {feedback && (!feedback.error || !canConfirm) && (
          <p
            ref={feedbackRef}
            tabIndex={-1}
            className={`ballot-message ${feedback.error ? "is-error" : ""}`}
            role={feedback.error ? "alert" : "status"}
          >{feedback.message}</p>
        )}
        {nextAction}
        {candidates.length > 0 ? (
          <ProgressiveCardGrid className="ballot-candidates" aria-labelledby={candidatesHeading} items={candidates}
            eager={preview} moreLabel="Show more candidates" renderCard={(candidate, index) => (
              <CandidateOption key={candidate.id} candidate={candidate} number={candidate.no || index + 1} draft={activeDraft}
                votedTitles={votedTitles} closed={closed} submitting={submitting} onSelect={onSelect} preview={preview} />
            )} />
        ) : <p className="ballot-empty">No candidates have been added to this ballot.</p>}
        {canConfirm && (
          <VoteConfirmation choice={activeDraft && { name: candidate.name, title: activeDraft.title }}
            submitting={submitting} onSubmit={onSubmit} feedback={feedback} barRef={barRef} />
        )}
      </div>
    </div>
  );
}

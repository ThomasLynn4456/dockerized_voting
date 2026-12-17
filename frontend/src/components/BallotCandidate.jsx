import { useId } from "react";
import CandidateGallery from "./CandidateGallery";
import CandidateProfile from "./CandidateProfile";
import resolveCandidatePhoto from "../utils/candidatePhoto";
import useNearViewport from "../utils/useNearViewport";

export default function BallotCandidate({ candidate, number, titles, votedTitles, closed, submitting, onChoose }) {
  const { name } = candidate;
  const nameId = useId();
  const { ref, ready, load, entry } = useNearViewport({ preload: Boolean(candidate.photo || candidate.gallery?.length) });

  return (
    <article className="voter-candidate" ref={ref} onFocusCapture={load} data-card-entry={entry} tabIndex={-1} aria-labelledby={nameId}>
      <CandidateGallery candidate={candidate} resolveImageUrl={resolveCandidatePhoto} className="voter-candidate-photo" ready={ready} />
      <div className="voter-candidate-content">
        <CandidateProfile candidate={candidate} number={number} nameId={nameId} />
        {titles.length > 0 && (
          <div className="voter-candidate-actions">
            {titles.map((title) => {
              const voted = votedTitles.has(title.toLowerCase());
              return (
                <button
                  className={`voter-button ${voted ? "is-voted" : ""}`}
                  key={title}
                  type="button"
                  disabled={voted || closed || submitting}
                  aria-label={voted ? `${title}, already voted` : closed ? `${title}, voting closed` : `Vote for ${name} for ${title}`}
                  onClick={() => onChoose({ candidate, title })}
                >
                  <span>{closed || voted ? title : `Vote for ${title}`}</span>
                  {voted ? <small><span aria-hidden="true">✓</span> Already voted</small>
                    : closed ? <small>Closed</small> : <span aria-hidden="true">→</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}

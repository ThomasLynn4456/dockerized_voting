import CandidateGallery from "./CandidateGallery";
import CandidateProfile from "./CandidateProfile";
import resolveCandidatePhoto from "../utils/candidatePhoto";
import useViewportReveal from "../utils/useViewportReveal";

export default function BallotCandidate({ candidate, number, titles, votedTitles, closed, submitting, onChoose }) {
  const { name } = candidate;
  const { ref, revealed, ready, reveal } = useViewportReveal({ preload: true });

  return (
    <article className="voter-candidate voter-reveal-card" ref={ref} data-revealed={revealed} onFocusCapture={reveal}>
      <div className="voter-candidate-photo">
        <CandidateGallery candidate={candidate} resolveImageUrl={resolveCandidatePhoto} ready={ready} />
      </div>
      <div className="voter-candidate-content">
        <CandidateProfile candidate={candidate} number={number} />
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

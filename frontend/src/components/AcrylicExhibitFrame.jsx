import "./AcrylicExhibitFrame.css";

export default function AcrylicExhibitFrame({ position, children }) {
  return (
    <div className="exhibit-frame" data-position={position}>
      <span className="exhibit-face exhibit-face-back" aria-hidden="true" />
      <span className="exhibit-face exhibit-face-left" aria-hidden="true" />
      <span className="exhibit-face exhibit-face-right" aria-hidden="true" />
      <span className="exhibit-face exhibit-face-top" aria-hidden="true" />
      <span className="exhibit-face exhibit-face-bottom" aria-hidden="true" />
      <span className="exhibit-eyelet is-left" aria-hidden="true" />
      <span className="exhibit-eyelet is-right" aria-hidden="true" />
      <div className="exhibit-face exhibit-face-front">{children}</div>
    </div>
  );
}

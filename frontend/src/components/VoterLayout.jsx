import { useEffect, useId, useRef } from "react";

export function VotingStatus({ closed, countdown, schedule }) {
  const text = closed ? "Voting closed" : countdown ? `Closes in ${countdown.text}` : schedule ? "Voting open" : "Voting status unavailable";
  return (
    <span className={`voter-status ${closed ? "is-closed" : schedule ? "is-open" : ""}`}>
      <span className="voter-status-dot" aria-hidden="true" />
      {text}
    </span>
  );
}

export function VoterDialog({ title, children, cancelLabel = "Cancel", onClose, confirmLabel, onConfirm, busy, confirmDisabled, error }) {
  const dialog = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="voter-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{children}</p>
      {error && <p className="voter-feedback is-error" role="alert">{error}</p>}
      <div className="voter-dialog-actions">
        <button className="voter-button is-secondary" type="button" autoFocus disabled={busy} onClick={onClose}>{cancelLabel}</button>
        <button className="voter-button" type="button" disabled={busy || confirmDisabled} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}

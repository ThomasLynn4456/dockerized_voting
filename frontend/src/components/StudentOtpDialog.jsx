import { useEffect, useRef, useState } from "react";

const CODE_LENGTH = 6;

export default function StudentOtpDialog({ phoneNumber, onVerify, onDismiss }) {
  const dialogRef = useRef(null);
  const inputs = useRef([]);
  const [digits, setDigits] = useState(() => Array(CODE_LENGTH).fill(""));
  const [message, setMessage] = useState("");
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    inputs.current[0]?.focus();
    return () => dialog.close();
  }, []);

  const enterDigits = (index, value) => {
    const entered = value.replace(/\D/g, "").slice(0, CODE_LENGTH);
    const start = entered.length === CODE_LENGTH ? 0 : index;
    setDigits(current => {
      const next = [...current];
      if (entered) {
        const available = entered.slice(0, CODE_LENGTH - start);
        next.splice(start, available.length, ...available);
      } else {
        next[index] = "";
      }
      return next;
    });
    setMessage("");
    if (entered) inputs.current[Math.min(start + entered.length, CODE_LENGTH - 1)]?.focus();
  };

  const handleKeyDown = (event, index) => {
    if (verifying) return;
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      enterDigits(index - 1, "");
      inputs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowRight" && index < CODE_LENGTH - 1) {
      event.preventDefault();
      inputs.current[index + 1]?.focus();
    }
  };

  const dismiss = () => {
    if (verifying) return;
    dialogRef.current.close();
    onDismiss();
  };

  const submitCode = async (event) => {
    event.preventDefault();
    if (verifying) return;
    const emptyIndex = digits.indexOf("");
    if (emptyIndex !== -1) {
      setMessage("Enter all six digits from Telegram.");
      inputs.current[emptyIndex]?.focus();
      return;
    }

    setMessage("");
    setVerifying(true);
    try {
      await onVerify(digits.join(""));
    } catch (error) {
      setMessage(error.message || "We couldn’t verify that code. Try again.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <dialog className="welcome-otp-dialog" ref={dialogRef} aria-labelledby="welcome-otp-title"
      aria-describedby="welcome-otp-instructions" onCancel={event => { event.preventDefault(); dismiss(); }}>
      <h2 id="welcome-otp-title">Check Telegram</h2>
      <p id="welcome-otp-instructions" className="welcome-instructions">
        Enter the six-digit code from Telegram to sign in with <strong>{phoneNumber}</strong>.
      </p>
      <form className="welcome-otp-form" onSubmit={submitCode} aria-busy={verifying}>
        <div className="welcome-field">
          <span className="welcome-label" id="welcome-otp-label">Verification code</span>
          <div className="welcome-otp-digits" role="group" aria-labelledby="welcome-otp-label">
            {digits.map((digit, index) => (
              <input key={index} ref={input => { inputs.current[index] = input; }}
                type="text" inputMode="numeric" autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${index + 1} of ${CODE_LENGTH}`} value={digit} readOnly={verifying}
                maxLength={index === 0 ? CODE_LENGTH : 1}
                onFocus={event => event.currentTarget.select()}
                onChange={event => enterDigits(index, event.target.value)}
                onKeyDown={event => handleKeyDown(event, index)}
                onPaste={event => {
                  event.preventDefault();
                  if (!verifying) enterDigits(index, event.clipboardData.getData("text"));
                }}
              />
            ))}
          </div>
          <p className="welcome-hint">The code expires after 5 minutes.</p>
        </div>
        {message && <p className="welcome-error" role="alert">{message}</p>}
        <button className="welcome-primary" type="submit" disabled={verifying}>
          {verifying ? "Verifying code…" : "Verify and sign in"}
        </button>
        <button className="welcome-back" type="button" onClick={dismiss} disabled={verifying}>Back to sign-in</button>
      </form>
    </dialog>
  );
}

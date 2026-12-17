import { useEffect, useEffectEvent, useRef, useState } from "react";
import apiFetch from "../services/apiFetch";

const CODE_LENGTH = 6;
const RESEND_DELAY_SECONDS = 60;
const CODE_LIFETIME_MS = 5 * 60 * 1000;
const emptyCode = () => Array(CODE_LENGTH).fill("");
const timeLeft = (deadline, now) => Math.max(0, Math.ceil((deadline - now) / 1000));

function retryAt(response, now) {
  const seconds = Number(response.headers.get("Retry-After"));
  return now + (Number.isFinite(seconds) && seconds > 0 ? seconds : RESEND_DELAY_SECONDS) * 1000;
}

function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

async function responseMessage(response, fallback) {
  const body = await response.json().catch(() => null);
  return typeof body?.message === "string" && body.message.trim() ? body.message : fallback;
}

export default function StudentOtpDialog({ open, onVerified, onReconnect, onDismiss }) {
  const dialogRef = useRef(null);
  const inputs = useRef([]);
  const requested = useRef(false);
  const busy = useRef(false);
  const [digits, setDigits] = useState(emptyCode);
  const [message, setMessage] = useState("");
  const [codeAvailable, setCodeAvailable] = useState(false);
  const [sending, setSending] = useState(false);
  const [verification, setVerification] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [verifyAt, setVerifyAt] = useState(0);
  const [expiresAt, setExpiresAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const resendWait = timeLeft(resendAt, now);
  const verifyWait = timeLeft(verifyAt, now);
  const codeTime = timeLeft(expiresAt, now);
  const expired = expiresAt > 0 && codeTime === 0;
  const timerEndsAt = Math.max(resendAt, verifyAt, expiresAt);
  const waitingForHome = Boolean(verification);
  const sendFirstCode = useEffectEvent(sendCode);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  useEffect(() => {
    if (open && !requested.current) {
      requested.current = true;
      sendFirstCode();
    }
  }, [open]);

  useEffect(() => {
    if (open && codeAvailable) inputs.current[0]?.focus();
  }, [open, codeAvailable]);

  useEffect(() => {
    if (!open || !timerEndsAt) return;
    let timer;
    function tick() {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      if (time < timerEndsAt) timer = window.setTimeout(tick, 1000);
    }
    timer = window.setTimeout(tick, 0);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [open, timerEndsAt]);

  async function sendCode() {
    if (busy.current || resendAt > Date.now()) return;
    busy.current = true;
    setSending(true);
    setMessage("");
    try {
      const response = await apiFetch("/api/voters/request-otp", { method: "POST" });
      const receivedAt = Date.now();
      setNow(receivedAt);
      if (response.status === 403) {
        onReconnect();
      } else if (response.status === 429) {
        setResendAt(retryAt(response, receivedAt));
        setCodeAvailable(true);
        setMessage("If you already received a code for this tab, enter it below. You can also wait to request a new one.");
      } else if (response.ok) {
        setResendAt(receivedAt + RESEND_DELAY_SECONDS * 1000);
        setExpiresAt(receivedAt + CODE_LIFETIME_MS);
        setDigits(emptyCode());
        setCodeAvailable(true);
        inputs.current[0]?.focus();
      } else {
        setMessage(await responseMessage(response, "We couldn’t send your code. Try again."));
      }
    } catch {
      setMessage("We couldn’t reach the sign-in service. Try again.");
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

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
    if (waitingForHome || sending) return;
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
    if (waitingForHome) return;
    dialogRef.current.close();
    onDismiss();
  };

  const submitCode = async (event) => {
    event.preventDefault();
    if (busy.current || !codeAvailable) return;
    const time = Date.now();
    setNow(time);
    if (verifyAt > time || (expiresAt && expiresAt <= time)) return;
    const emptyIndex = digits.indexOf("");
    if (emptyIndex !== -1) {
      setMessage("Enter all six digits from Telegram.");
      inputs.current[emptyIndex]?.focus();
      return;
    }

    setMessage("");
    busy.current = true;
    setVerification("verifying");
    try {
      const response = await apiFetch("/api/voters/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: digits.join("") }),
      });
      if (response.ok) {
        setVerification("verified");
        onVerified();
        return;
      }
      if (response.status === 403) {
        onReconnect();
      } else if (response.status === 429) {
        const receivedAt = Date.now();
        setNow(receivedAt);
        setVerifyAt(retryAt(response, receivedAt));
      } else {
        setMessage(await responseMessage(response, "We couldn’t verify that code. Try again."));
      }
    } catch {
      setMessage("We couldn’t reach the sign-in service. Try again.");
    }
    busy.current = false;
    setVerification("");
  };

  return (
    <dialog className="welcome-otp-dialog" ref={dialogRef} aria-labelledby="welcome-otp-title"
      aria-describedby="welcome-otp-summary" onCancel={event => { event.preventDefault(); dismiss(); }}>
      <header className="welcome-otp-header">
        <h2 id="welcome-otp-title">Check Telegram</h2>
        <button className="welcome-otp-close" type="button" onClick={dismiss} disabled={waitingForHome}
          aria-label="Close verification popup">×</button>
      </header>
      <p id="welcome-otp-summary" className="welcome-otp-summary" role="status">
        {sending ? "Sending your code to Telegram…" : expired ? "This code has expired. Reconnect Telegram to get a fresh code."
          : codeAvailable ? "Enter the latest six-digit code from Telegram. Codes are valid for five minutes."
          : "Request a verification code to continue."}
      </p>
      <form className="welcome-otp-form" onSubmit={submitCode} aria-busy={waitingForHome || sending}>
        {codeAvailable && !expired && (
          <div className="welcome-field">
            <div className="welcome-otp-field-heading">
              <span className="welcome-label" id="welcome-otp-label">Verification code</span>
              {codeTime > 0 && <span className="welcome-otp-time">Expires in {formatTime(codeTime)}</span>}
            </div>
            <div className="welcome-otp-digits" role="group" aria-labelledby="welcome-otp-label">
              {digits.map((digit, index) => (
                <input key={index} ref={input => { inputs.current[index] = input; }}
                  type="text" inputMode="numeric" autoComplete={index === 0 ? "one-time-code" : "off"}
                  aria-label={`Digit ${index + 1} of ${CODE_LENGTH}`} value={digit} readOnly={waitingForHome || sending}
                  maxLength={index === 0 ? CODE_LENGTH : 1}
                  onFocus={event => event.currentTarget.select()}
                  onChange={event => enterDigits(index, event.target.value)}
                  onKeyDown={event => handleKeyDown(event, index)}
                  onPaste={event => {
                    event.preventDefault();
                    if (!waitingForHome && !sending) enterDigits(index, event.clipboardData.getData("text"));
                  }}
                />
              ))}
            </div>
          </div>
        )}
        {!expired && verifyWait > 0 && (
          <p className="welcome-error" role="alert">Too many verification attempts. Wait for the countdown, then use the latest code Telegram sent you.</p>
        )}
        {!expired && message && <p className="welcome-error" role="alert">{message}</p>}
        {codeAvailable && !expired && (
          <button className="signin-action" type="submit" disabled={waitingForHome || sending || verifyWait > 0}>
            {verification === "verified" ? "Opening student home…" : waitingForHome ? "Verifying code…"
              : verifyWait > 0 ? `Try again in ${formatTime(verifyWait)}` : "Verify and sign in"}
          </button>
        )}
        {expired ? (
          <button className="signin-action" type="button" onClick={onReconnect} disabled={waitingForHome || sending}>
            Reconnect Telegram
          </button>
        ) : (!sending || codeAvailable) && (
          <button className={`signin-action${codeAvailable ? " welcome-otp-resend" : ""}`} type="button"
            onClick={sendCode} disabled={sending || waitingForHome || resendWait > 0 || verifyWait > 0}>
            {resendWait > 0 ? `Resend in ${resendWait}s` : codeAvailable ? "Send a new code" : "Try sending again"}
          </button>
        )}
      </form>
    </dialog>
  );
}

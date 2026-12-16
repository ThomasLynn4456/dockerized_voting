import apiFetch from "../services/apiFetch";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentOtpDialog from "../components/StudentOtpDialog";
import { fetchCurrentStudent } from "../utils/studentSession";
import useTelegramConnection from "../utils/useTelegramConnection";
import { useLiveRefresh } from "../utils/liveRefresh";
import {
  DEFAULT_WELCOME_IMAGE, DEFAULT_WELCOME_INTRO, WELCOME_CHANNEL, fetchWelcomeContent, restoreCampusPhoto,
} from "../services/welcomeContent";
import "./Welcome.css";

const DEFAULT_CONTENT = { intro: DEFAULT_WELCOME_INTRO, imageUrl: null };

async function readJsonResponse(response) {
  const body = await response.text();
  if (!body) return null;

  try {
    return JSON.parse(body);
  } catch {
    // Spring and reverse proxies can return useful plain-text error bodies.
    return body;
  }
}

function responseMessage(data, fallback) {
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data.message === "string" && data.message.trim()) return data.message;
  return fallback;
}

function Welcome({ resumeSession = false }) {
  const navigate = useNavigate();
  const [currentStudent, setCurrentStudent] = useState(null);
  const [content, setContent] = useState(null);
  const [showVerification, setShowVerification] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const sendButton = useRef(null);
  const { linked, pending, connectionError, startConnection, resetConnection } = useTelegramConnection();

  useLiveRefresh(async (signal) => {
    try {
      const next = await fetchWelcomeContent(signal);
      if (!signal.aborted) setContent(next);
    } catch {
      if (!signal.aborted || signal.reason?.name === "TimeoutError") {
        setContent((current) => current ?? DEFAULT_CONTENT);
      }
    }
  }, { interval: 30_000, channelName: WELCOME_CHANNEL });

  useEffect(() => {
    let active = true;
    fetchCurrentStudent()
      .then((student) => {
        if (!active) return;
        setCurrentStudent(student);
        if (student && resumeSession) navigate("/home", { replace: true });
      })
      .catch(() => {
        // Keep the sign-in form available if the session check fails.
      });
    return () => {
      active = false;
    };
  }, [navigate, resumeSession]);

  const requestCode = async (event) => {
    event.preventDefault();
    if (submitting || !linked) return;
    setMessage("");

    setSubmitting(true);
    try {
      const response = await apiFetch("/api/voters/request-otp", {
        method: "POST",
      });
      if (!response.ok) {
        if (response.status === 403) resetConnection();
        throw new Error(responseMessage(await readJsonResponse(response), "We couldn’t send your code. Try again in a moment."));
      }
      setShowVerification(true);
    } catch (error) {
      setMessage(error.message || "We couldn’t send your code. Try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  };

  const verifyCode = async (otp) => {
    const response = await apiFetch("/api/voters/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ otp }),
    });
    if (!response.ok) {
      throw new Error(responseMessage(await readJsonResponse(response), "We couldn’t verify that code. Try again."));
    }
    resetConnection();
    navigate("/home");
  };

  return (
    <main className="welcome-screen">
      <div className="welcome-body">
        <div className="welcome-card">
          <section className="welcome-event" aria-labelledby="welcome-event-title">
            <div className="welcome-event-copy voter-intro-text">
              <p className="welcome-edition">2026 <span aria-hidden="true">/</span> Student voting</p>
              <h1 id="welcome-event-title">Freshers’ <em>Welcome</em></h1>
              {content?.intro && <p className="welcome-intro">{content.intro}</p>}
            </div>
            {content && (
              <img className="welcome-campus" src={content.imageUrl || DEFAULT_WELCOME_IMAGE}
                alt="" loading="lazy" decoding="async" onError={restoreCampusPhoto} />
            )}
          </section>

          {currentStudent ? (
            <section className="welcome-signin" aria-labelledby="welcome-resume-title">
              <h2 id="welcome-resume-title" className="voter-intro-text">Welcome back</h2>
              <Link className="welcome-primary" to="/home">Continue to ballot <span aria-hidden="true">→</span></Link>
            </section>
          ) : (
            <section className="welcome-signin" aria-labelledby="welcome-form-title">
              <h2 id="welcome-form-title" className="voter-intro-text">Student sign-in</h2>
              <form onSubmit={requestCode} noValidate aria-busy={submitting}>
                <div className="welcome-field">
                  <div className="welcome-telegram-status" role="status">
                    {linked && (
                      <div className="welcome-connected">
                        <span aria-hidden="true">✓</span>
                        Telegram connected
                      </div>
                    )}
                    {!linked && pending && <p>Tap <strong>Start</strong> in Telegram, then return here.</p>}
                  </div>
                  {!linked && (
                    <a className="welcome-connect" href="/api/telegram/launch" target="_blank" rel="noopener noreferrer"
                      onClick={() => { setMessage(""); startConnection(); }}>
                      {pending ? "Reopen Telegram" : "Connect Telegram"} <span aria-hidden="true">↗</span>
                    </a>
                  )}
                </div>

                {(message || connectionError) && <p className="welcome-error" role="alert">{message || connectionError}</p>}

                <button className="welcome-primary" type="submit" disabled={submitting || !linked}
                  ref={sendButton}>
                  {submitting ? "Sending code…" : "Send verification code"}
                  {!submitting && <span aria-hidden="true">→</span>}
                </button>
              </form>
              {showVerification && (
                <StudentOtpDialog onVerify={verifyCode}
                  onDismiss={() => {
                    setShowVerification(false);
                    sendButton.current?.focus();
                  }} />
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

export default Welcome;

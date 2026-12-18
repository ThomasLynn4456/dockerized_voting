import PhotoReveal from "../components/PhotoReveal";
import { useEffect, useRef, useState } from "react";
import StudentOtpDialog from "../components/StudentOtpDialog";
import LineReveal from "../components/LineReveal";
import { fetchCurrentStudent } from "../utils/studentSession";
import useTelegramConnection, { clearPendingTelegramLink } from "../utils/useTelegramConnection";
import { useLiveRefresh } from "../utils/liveRefresh";
import {
  DEFAULT_WELCOME_IMAGE, DEFAULT_WELCOME_INTRO, WELCOME_CHANNEL, fetchWelcomeContent,
} from "../services/welcomeContent";
import "./Welcome.css";

const DEFAULT_CONTENT = { intro: DEFAULT_WELCOME_INTRO, imageUrl: null };

function Welcome({ resumeSession = false }) {
  const [currentStudent, setCurrentStudent] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [content, setContent] = useState(null);
  const [dismissedVerification, setDismissedVerification] = useState(false);
  const [message, setMessage] = useState("");
  const verificationButton = useRef(null);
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
        if (student && resumeSession) window.location.replace("/home");
      })
      .catch(() => {
        // Keep the sign-in form available if the session check fails.
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [resumeSession]);

  function connectTelegram() {
    setMessage("");
    setDismissedVerification(false);
    startConnection();
  }

  function reconnectTelegram() {
    resetConnection();
    setMessage("Your Telegram connection expired. Connect again to request a code.");
  }

  function finishSignIn() {
    clearPendingTelegramLink();
    // Load the current build when sign-in was left open across a frontend update.
    window.location.replace("/home");
  }

  function dismissVerification() {
    setDismissedVerification(true);
    verificationButton.current?.focus();
  }

  return (
    <main className="welcome-screen">
      <div className="welcome-body">
        <div className="welcome-card">
          <section className="welcome-event" aria-labelledby="welcome-event-title">
            <div className="welcome-event-copy">
              <LineReveal as="p" className="site-eyebrow">MTU Student Voting</LineReveal>
              <LineReveal as="h1" id="welcome-event-title">Freshers’ <em>Welcome</em></LineReveal>
              {content?.intro && <LineReveal as="p" className="welcome-intro" delay={85} direction="right">{content.intro}</LineReveal>}
            </div>
            <PhotoReveal className="welcome-campus" src={content ? content.imageUrl || DEFAULT_WELCOME_IMAGE : undefined}
              alt="" loading="lazy" fallbackSrc={DEFAULT_WELCOME_IMAGE} />
          </section>

          {currentStudent ? (
            <section className="welcome-signin" aria-labelledby="welcome-resume-title">
              <LineReveal as="h2" key="resume" id="welcome-resume-title" direction="right">Welcome back</LineReveal>
              <a className="signin-action welcome-action" href="/home">Continue to ballot <span aria-hidden="true">→</span></a>
            </section>
          ) : (
            <section className="welcome-signin" aria-labelledby="welcome-form-title">
              <LineReveal as="h2" key="sign-in" id="welcome-form-title" direction="right">Student sign-in</LineReveal>
              <div className="welcome-signin-actions">
                <div className="welcome-telegram-status" role="status">
                  {linked ? <p className="welcome-connected"><span aria-hidden="true">✓</span> Telegram connected</p>
                    : pending ? <p>Tap <strong>Start</strong> in Telegram, then return here for your sign-in code.</p>
                    : <p>Use your Telegram account to sign in and vote.</p>}
                </div>
                {(message || connectionError) && <p className="welcome-error" role="alert">{message || connectionError}</p>}
                {linked ? (
                  <button className="signin-action welcome-action" type="button" aria-haspopup="dialog" disabled={checkingSession} ref={verificationButton}
                    onClick={() => setDismissedVerification(false)}>
                    Enter verification code <span aria-hidden="true">→</span>
                  </button>
                ) : (
                  <a className="signin-action welcome-action" href="/api/telegram/launch" target="_blank" rel="noopener noreferrer"
                    onClick={connectTelegram}>
                    {pending ? "Reopen Telegram" : "Connect Telegram"} <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>
              {linked && !checkingSession && (
                <StudentOtpDialog open={!dismissedVerification} onVerified={finishSignIn} onReconnect={reconnectTelegram}
                  onDismiss={dismissVerification} />
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

export default Welcome;

import apiFetch from "../services/apiFetch";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentOtpDialog from "../components/StudentOtpDialog";
import { fetchCurrentStudent } from "../utils/studentSession";
import { fetchVotingTime, useVotingCountdown } from "../utils/votingTime";
import "./Welcome.css";

import logo from "./img/logo.png";
import campusPhoto from "./img/images.jpg";

const WELCOME_DRAFT_KEY = "voting_welcome_draft";
const TELEGRAM_LINK_PENDING_KEY = "voting_telegram_link_pending";
const EMPTY_FORM = { phoneNumber: "", telegramChatId: "" };

function myanmarLocalDigits(value) {
  return value.replace(/\D/g, "").replace(/^95/, "").replace(/^0+/, "");
}

function loadWelcomeDraft() {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(WELCOME_DRAFT_KEY));
    if (!saved || typeof saved !== "object") return EMPTY_FORM;
    return {
      phoneNumber: typeof saved.phoneNumber === "string" ? saved.phoneNumber : "",
      telegramChatId: typeof saved.telegramChatId === "string" ? saved.telegramChatId : "",
    };
  } catch {
    return EMPTY_FORM;
  }
}

function loadTelegramLinkPending() {
  try {
    return window.sessionStorage.getItem(TELEGRAM_LINK_PENDING_KEY) === "true";
  } catch {
    return false;
  }
}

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
  const [formData, setFormData] = useState(loadWelcomeDraft);
  const [verificationPhone, setVerificationPhone] = useState("");
  const phoneInput = useRef(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [telegramLink, setTelegramLink] = useState(() => loadTelegramLinkPending() ? "launched" : "");
  const [telegramConnected, setTelegramConnected] = useState(() => Boolean(loadWelcomeDraft().telegramChatId));
  const [votingSchedule, setVotingSchedule] = useState(null);
  const [scheduleError, setScheduleError] = useState("");
  const { countdown, isVotingClosed } = useVotingCountdown(votingSchedule);
  const phoneNumber = `+95${myanmarLocalDigits(formData.phoneNumber)}`;
  const hasValidPhone = /^\+95\d{7,11}$/.test(phoneNumber);

  useEffect(() => {
    fetchVotingTime()
      .then((schedule) => {
        setVotingSchedule(schedule);
        setScheduleError("");
      })
      .catch(() => setScheduleError("Voting hours unavailable"));
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(WELCOME_DRAFT_KEY, JSON.stringify(formData));
    } catch {
      // Safari can disable storage in some private browsing configurations.
    }
  }, [formData]);

  useEffect(() => {
    try {
      if (telegramLink && !telegramConnected) {
        window.sessionStorage.setItem(TELEGRAM_LINK_PENDING_KEY, "true");
      } else {
        window.sessionStorage.removeItem(TELEGRAM_LINK_PENDING_KEY);
      }
    } catch {
      // Keep the in-memory flow working when storage is unavailable.
    }
  }, [telegramLink, telegramConnected]);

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

  useEffect(() => {
    if (!hasValidPhone || !telegramLink || telegramConnected) return undefined;

    let consecutiveErrors = 0;
    const timer = window.setInterval(async () => {
      try {
        const statusResponse = await apiFetch("/api/telegram/link/status", { credentials: "include" });
        const status = await readJsonResponse(statusResponse);
        if (statusResponse.ok && status?.linked) {
          setTelegramConnected(true);
          setFormData((current) => ({ ...current, telegramChatId: String(status.chatId || "") }));
          setMessage("");
          window.clearInterval(timer);
        } else if (!statusResponse.ok) {
          consecutiveErrors += 1;
          if (consecutiveErrors > 15) {
            window.clearInterval(timer);
            setMessage("Connection check timed out. Please click Connect Telegram again.");
          }
        }
      } catch {
        consecutiveErrors += 1;
        if (consecutiveErrors > 15) {
          window.clearInterval(timer);
          setMessage("We couldn’t check your Telegram connection. Try connecting again.");
        }
      }
    }, 2000);

    return () => window.clearInterval(timer);
  }, [hasValidPhone, telegramLink, telegramConnected]);

  const requirePhone = () => {
    if (hasValidPhone) return true;
    setMessage("Enter a valid Myanmar mobile number beginning with +95.");
    phoneInput.current?.focus();
    return false;
  };

  const connectTelegram = async () => {
    if (!requirePhone()) return;
    setMessage("");
    try {
      const response = await apiFetch("/api/telegram/link", { credentials: "include" });
      const data = await readJsonResponse(response);
      if (!response.ok) {
        setMessage(responseMessage(data, "Telegram is unavailable. Try again in a moment."));
        return;
      }
      if (data?.url) {
        setTelegramLink("launched");
        const opened = window.open(data.url, "_blank");
        if (!opened) {
          window.location.href = data.url;
        }
      }
    } catch (err) {
      const telegramWindow = window.open("/api/telegram/launch", "_blank");
      if (telegramWindow) {
        setTelegramLink("launched");
      } else {
        setTelegramLink("");
        setMessage(err.message || "Please allow pop-ups, then click Connect Telegram again.");
      }
    }
  };

  const updatePhone = (event) => {
    const localDigits = myanmarLocalDigits(event.target.value);
    setFormData(current => ({ ...current, phoneNumber: `+95 ${localDigits}` }));
    setMessage("");
  };

  const requestCode = async (event) => {
    event.preventDefault();
    if (submitting || !requirePhone()) return;
    setMessage("");

    const telegramChatId = formData.telegramChatId.trim();
    if (!telegramConnected || !/^\d+$/.test(telegramChatId)) {
      setMessage("Connect Telegram before requesting your code.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiFetch("/api/voters/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber, telegramChatId }),
      });
      if (!response.ok) {
        if (response.status === 403) {
          setTelegramConnected(false);
          setTelegramLink("");
          setFormData(current => ({ ...current, telegramChatId: "" }));
        }
        throw new Error(responseMessage(await readJsonResponse(response), "We couldn’t send your code. Try again in a moment."));
      }
      setVerificationPhone(phoneNumber);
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
      body: JSON.stringify({ phoneNumber: verificationPhone, otp }),
    });
    if (!response.ok) {
      throw new Error(responseMessage(await readJsonResponse(response), "We couldn’t verify that code. Try again."));
    }
    try {
      window.sessionStorage.removeItem(WELCOME_DRAFT_KEY);
      window.sessionStorage.removeItem(TELEGRAM_LINK_PENDING_KEY);
    } catch {
      // The completed login does not depend on draft cleanup.
    }
    navigate("/home");
  };

  return (
    <main className="welcome-screen">
      <header className="welcome-masthead">
        <div className="welcome-brand">
          <img src={logo} alt="" width="54" height="54" />
          <span>Mandalay Technological University</span>
        </div>
      </header>

      <div className="welcome-body">
        <div className="welcome-card">
          <section className="welcome-event" aria-labelledby="welcome-event-title">
            <div className="welcome-event-copy">
              <p className="welcome-edition">2026 <span aria-hidden="true">/</span> Student voting</p>
              <h1 id="welcome-event-title">Freshers’ <em>Welcome</em></h1>
              <p className="welcome-intro">Choose your King, Queen, and other title winners.</p>
              {(isVotingClosed || scheduleError) && (
                <p className="welcome-deadline" role="status">{scheduleError || "Voting closed"}</p>
              )}
              {votingSchedule?.deadline && (
                <div className="welcome-deadline">
                  <p>{isVotingClosed ? "Voting deadline" : "Voting closes"} <time dateTime={votingSchedule.deadline}>
                    {new Date(votingSchedule.deadline).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </time></p>
                  {!isVotingClosed && countdown && <p role="timer">{countdown.text} remaining</p>}
                </div>
              )}
            </div>
            <img className="welcome-campus" src={campusPhoto} alt="Main building on the university campus" />
          </section>

          {currentStudent ? (
            <section className="welcome-signin" aria-labelledby="welcome-resume-title">
              <h2 id="welcome-resume-title">Welcome back</h2>
              <p className="welcome-instructions">You’re signed in as {currentStudent.phoneNumber}.</p>
              <Link className="welcome-primary" to="/home">Continue to ballot <span aria-hidden="true">→</span></Link>
            </section>
          ) : (
            <section className="welcome-signin" aria-labelledby="welcome-form-title">
              <h2 id="welcome-form-title">Student sign-in</h2>
              <p className="welcome-instructions">
                Enter your mobile number first, then connect Telegram to get your sign-in code.
              </p>

              <form id="welcome-voting-form" onSubmit={requestCode} noValidate>
                <div className="welcome-field">
                  <label htmlFor="phoneNumber">Phone number</label>
                  <input id="phoneNumber" name="phoneNumber" ref={phoneInput} type="tel"
                    autoComplete="tel" inputMode="tel" readOnly={submitting}
                    value={formData.phoneNumber || "+95 "} onChange={updatePhone}
                    aria-describedby="welcome-phone-hint" required />
                  <p className="welcome-hint" id="welcome-phone-hint">Use your Myanmar mobile number.</p>
                </div>
                <div className="welcome-field">
                  <span className="welcome-label">Telegram account</span>
                  <button className="welcome-connect" type="button" onClick={connectTelegram}
                    disabled={!hasValidPhone || telegramConnected} data-connected={telegramConnected}
                    aria-describedby="welcome-telegram-hint">
                    {telegramConnected ? "Telegram connected" : telegramLink ? "Reopen Telegram" : "Connect Telegram"}
                    <span aria-hidden="true">{telegramConnected ? "✓" : "↗"}</span>
                  </button>
                  <p className="welcome-hint" id="welcome-telegram-hint" role="status">
                    {!hasValidPhone ? "Enter a valid phone number to continue."
                      : telegramConnected ? "Ready to receive your code."
                      : telegramLink ? "Waiting for you to tap Start in the bot."
                      : <>Open the bot, tap <strong>Start</strong>, then return here.</>}
                  </p>
                </div>

                {message && <p className="welcome-error" role="alert">{message}</p>}

                <button className="welcome-primary" type="submit" disabled={submitting}>
                  {submitting ? "Sending code…" : "Send verification code"}
                  {!submitting && <span aria-hidden="true">→</span>}
                </button>
              </form>
              {verificationPhone && (
                <StudentOtpDialog phoneNumber={verificationPhone} onVerify={verifyCode}
                  onDismiss={() => setVerificationPhone("")} />
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

export default Welcome;

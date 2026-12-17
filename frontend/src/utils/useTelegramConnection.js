import { useEffect, useState } from "react";
import apiFetch from "../services/apiFetch";

const PENDING_KEY = "voting_telegram_link_pending";
const LINK_LIFETIME = 5 * 60 * 1000;
const CHECK_DELAY = 3000;

function readAttempt() {
  try {
    const startedAt = Number(window.sessionStorage.getItem(PENDING_KEY));
    return startedAt + LINK_LIFETIME > Date.now() ? startedAt : 0;
  } catch {
    return 0;
  }
}

function saveAttempt(startedAt) {
  try {
    if (startedAt) window.sessionStorage.setItem(PENDING_KEY, String(startedAt));
    else window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Sign-in works in memory if browser storage is disabled.
  }
}

export function clearPendingTelegramLink() {
  saveAttempt(0);
}

export default function useTelegramConnection() {
  const [startedAt, setStartedAt] = useState(readAttempt);
  const [linked, setLinked] = useState(false);
  const [connectionError, setConnectionError] = useState("");

  function resetConnection() {
    setStartedAt(0);
    setLinked(false);
    setConnectionError("");
    clearPendingTelegramLink();
  }

  function startConnection() {
    const now = Date.now();
    setConnectionError("");
    saveAttempt(now);
    setStartedAt(now);
  }

  useEffect(() => {
    if (!startedAt || linked) return;

    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    let checking = false;
    let sawActiveLink = false;
    let failures = 0;

    function stopWithError(message) {
      setStartedAt(0);
      setConnectionError(message);
      saveAttempt(0);
    }

    async function check() {
      if (checking || signal.aborted || document.hidden) return;
      window.clearTimeout(timer);
      if (Date.now() >= startedAt + LINK_LIFETIME) {
        stopWithError("This connection expired. Open Telegram again to retry.");
        return;
      }

      checking = true;
      let delay = CHECK_DELAY;
      try {
        const response = await apiFetch("/api/telegram/link/status", { signal, cache: "no-store" });
        if (response.status === 429) {
          delay = Math.max(delay, (Number(response.headers.get("Retry-After")) || 0) * 1000);
        } else {
          if (!response.ok) throw new Error();
          const status = await response.json();
          if (signal.aborted) return;
          failures = 0;
          if (status.linked) {
            setLinked(true);
            return;
          }
          if (status.error) {
            stopWithError(status.error);
            return;
          }
          if (status.available === false) {
            stopWithError("Telegram sign-in is currently unavailable.");
            return;
          }
          if (sawActiveLink && status.active === false) {
            stopWithError("This connection expired. Open Telegram again to retry.");
            return;
          }
          sawActiveLink ||= status.active === true;
        }
      } catch {
        if (signal.aborted) return;
        failures += 1;
        if (failures >= 3) {
          stopWithError("Couldn’t check the connection. Open Telegram again to retry.");
          return;
        }
      } finally {
        checking = false;
      }
      timer = window.setTimeout(check, delay);
    }

    function checkOnReturn() {
      if (document.visibilityState === "visible") check();
    }

    timer = window.setTimeout(check, CHECK_DELAY);
    document.addEventListener("visibilitychange", checkOnReturn);
    window.addEventListener("focus", checkOnReturn);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkOnReturn);
      window.removeEventListener("focus", checkOnReturn);
    };
  }, [linked, startedAt]);

  return { linked, pending: Boolean(startedAt && !linked), connectionError, startConnection, resetConnection };
}

import apiFetch from "../services/apiFetch";
import { useEffect, useState } from "react";
import { announceUpdate, useLiveRefresh } from "./liveRefresh";

const SCHEDULE_CHANNEL = "mtu-voting-schedule";

async function fetchVotingTime(signal) {
  const res = await apiFetch("/api/titles/voting-time", { cache: "no-store", signal });
  if (!res.ok) {
    const message = await res.text();
    throw new Error(message || `Failed to load voting schedule (${res.status})`);
  }
  return withServerTimeOffset(await res.json());
}

export async function saveVotingTime(payload) {
  const res = await apiFetch("/api/titles/voting-time", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Failed to update voting schedule");
  }
  const schedule = withServerTimeOffset(await res.json());
  announceUpdate(SCHEDULE_CHANNEL);
  return schedule;
}

export function useVotingSchedule(enabled = true) {
  const [schedule, setSchedule] = useState(null);
  const [scheduleError, setScheduleError] = useState("");
  const refreshSchedule = useLiveRefresh(async (signal) => {
    try {
      const next = await fetchVotingTime(signal);
      if (!signal.aborted) {
        setSchedule(next);
        setScheduleError("");
      }
    } catch (error) {
      if (!signal.aborted || signal.reason?.name === "TimeoutError") {
        setScheduleError(error.message || "Could not load the voting schedule.");
      }
    }
  }, { enabled, interval: 8_000, channelName: SCHEDULE_CHANNEL });

  function updateSchedule(next) {
    setSchedule(next);
    refreshSchedule();
  }

  return { schedule, scheduleError, refreshSchedule, updateSchedule };
}

function withServerTimeOffset(schedule) {
  const serverTime = Date.parse(schedule.serverTime);
  return {
    ...schedule,
    serverTimeOffset: Number.isFinite(serverTime) ? serverTime - Date.now() : 0,
  };
}

export function useVotingCountdown(schedule) {
  const [now, setNow] = useState(Date.now);
  const { deadline, serverTimeOffset = 0 } = schedule ?? {};
  const closedByServer = Boolean(schedule?.isClosed || schedule?.votingClosed);

  useEffect(() => {
    const target = Date.parse(deadline) - serverTimeOffset;
    if (closedByServer || !Number.isFinite(target)) return;
    let timer;

    function tick() {
      const current = Date.now();
      setNow(current);
      const remaining = target - current;
      if (remaining > 0) timer = window.setTimeout(tick, Math.min(1000, remaining));
    }

    tick();
    return () => window.clearTimeout(timer);
  }, [closedByServer, deadline, serverTimeOffset]);

  const countdown = formatRemainingTime(deadline, serverTimeOffset, now);
  return {
    countdown,
    isVotingClosed: closedByServer || Boolean(countdown?.expired),
  };
}

export function formatRemainingTime(deadlineStr, serverTimeOffset = 0, now = Date.now()) {
  if (!deadlineStr) return null;
  const target = new Date(deadlineStr).getTime();
  if (Number.isNaN(target)) return null;

  const diff = target - (now + serverTimeOffset);
  if (diff <= 0) {
    return { expired: true, text: "00:00:00", totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  const pad = (n) => String(n).padStart(2, "0");
  const text = days > 0
    ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
    : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

  return { expired: false, text, totalMs: diff, days, hours, minutes, seconds };
}

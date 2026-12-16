import { useCallback, useEffect, useEffectEvent, useRef } from "react";

function openChannel(name) {
  if (!name) return null;
  try {
    return new BroadcastChannel(name);
  } catch {
    return null;
  }
}

export function announceUpdate(name) {
  const channel = openChannel(name);
  channel?.postMessage("updated");
  channel?.close();
}

export function useLiveRefresh(load, { enabled = true, interval, channelName, refreshKey } = {}) {
  const handleLoad = useEffectEvent(load);
  const refreshNow = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    let pending;
    let timer;
    let active = true;

    async function refresh(force = false) {
      if (!active || (!force && (pending || document.hidden))) return;
      window.clearTimeout(timer);
      pending?.abort();
      const request = new AbortController();
      pending = request;
      const timeout = window.setTimeout(() => request.abort(new DOMException("Request timed out.", "TimeoutError")), 10_000);
      try {
        await handleLoad(request.signal);
      } finally {
        window.clearTimeout(timeout);
        if (pending === request) {
          pending = undefined;
          if (active && !document.hidden && interval) {
            timer = window.setTimeout(refresh, interval);
          }
        }
      }
    }

    function refreshWhenVisible() {
      if (document.hidden) window.clearTimeout(timer);
      else refresh();
    }

    const forceRefresh = () => refresh(true);
    refreshNow.current = forceRefresh;
    const channel = openChannel(channelName);
    channel?.addEventListener("message", forceRefresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("online", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);
    refresh(true);

    return () => {
      active = false;
      refreshNow.current = null;
      pending?.abort();
      window.clearTimeout(timer);
      channel?.close();
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("online", refreshWhenVisible);
      window.removeEventListener("focus", refreshWhenVisible);
    };
  }, [enabled, interval, channelName, refreshKey]);

  return useCallback(() => refreshNow.current?.(), []);
}

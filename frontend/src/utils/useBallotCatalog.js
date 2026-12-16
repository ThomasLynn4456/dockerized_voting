import { useState } from "react";
import apiFetch from "../services/apiFetch";
import { announceUpdate, useLiveRefresh } from "./liveRefresh";

const CATALOG_CHANNEL = "mtu-ballot-catalog";

export function announceBallotCatalogUpdate() {
  announceUpdate(CATALOG_CHANNEL);
}

async function loadList(path, signal) {
  const response = await apiFetch(path, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not load the ballot.");
  return response.json();
}

export default function useBallotCatalog(enabled) {
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  const refreshCatalog = useLiveRefresh(async (signal) => {
    try {
      const [titles, candidates] = await Promise.all([
        loadList("/api/titles", signal),
        loadList("/api/candidates", signal),
      ]);
      if (!signal.aborted) {
        setCatalog({ titles, candidates });
        setCatalogError("");
      }
    } catch {
      if (!signal.aborted || signal.reason?.name === "TimeoutError") {
        setCatalogError("Could not load the ballot. Please try again.");
      }
    }
  }, { enabled, interval: 30_000, channelName: CATALOG_CHANNEL });

  return { catalog, catalogError, refreshCatalog };
}

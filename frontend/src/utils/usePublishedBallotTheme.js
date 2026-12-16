import { useState } from "react";
import { APPEARANCE_CHANNEL, DEFAULT_BALLOT_HEADER, fetchBallotAppearance } from "./ballotAppearance";
import { useLiveRefresh } from "./liveRefresh";

export default function usePublishedBallotTheme(path) {
  const [published, setPublished] = useState(null);
  const [themeError, setThemeError] = useState(false);
  const retryTheme = useLiveRefresh(async (signal) => {
    try {
      const appearance = await fetchBallotAppearance(signal);
      const theme = appearance.themes.find((item) => item.id === appearance.activeThemeId);
      const navbarColor = appearance.navbarColors?.find((item) => item.id === appearance.activeNavbarColorId);
      if (!signal.aborted) {
        if (theme) setPublished({ theme, navbarColor, ballotHeader: appearance.ballotHeader });
        setThemeError(!theme);
      }
    } catch {
      if (!signal.aborted || signal.reason?.name === "TimeoutError") setThemeError(true);
    }
  }, { enabled: Boolean(path), interval: 30_000, channelName: APPEARANCE_CHANNEL, refreshKey: path });

  return {
    theme: published?.theme ?? null,
    navbarColor: published?.navbarColor,
    ballotHeader: published?.ballotHeader ?? DEFAULT_BALLOT_HEADER,
    themeError,
    retryTheme,
  };
}

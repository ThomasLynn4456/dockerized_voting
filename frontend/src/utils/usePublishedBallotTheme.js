import { useState } from "react";
import { APPEARANCE_CHANNEL, DEFAULT_BALLOT_HEADER, DEFAULT_BALLOT_THEME, fetchBallotAppearance, getHomeDecoration } from "./ballotAppearance";
import { useLiveRefresh } from "./liveRefresh";

export default function usePublishedBallotTheme() {
  const [published, setPublished] = useState(null);
  useLiveRefresh(async (signal) => {
    try {
      const appearance = await fetchBallotAppearance(signal);
      const theme = appearance.themes.find((item) => item.id === appearance.activeThemeId);
      const navbarColor = appearance.navbarColors?.find((item) => item.id === appearance.activeNavbarColorId);
      if (!signal.aborted && theme) {
        setPublished({ theme, navbarColor, ballotHeader: appearance.ballotHeader, homeDecorationId: appearance.homeDecorationId });
      }
    } catch {
      // Keep the current palette through a temporary settings failure.
    }
  }, { interval: 30_000, channelName: APPEARANCE_CHANNEL });

  return {
    theme: published?.theme ?? DEFAULT_BALLOT_THEME,
    navbarColor: published?.navbarColor,
    ballotHeader: published?.ballotHeader ?? DEFAULT_BALLOT_HEADER,
    homeDecorationId: getHomeDecoration(published?.homeDecorationId).id,
  };
}

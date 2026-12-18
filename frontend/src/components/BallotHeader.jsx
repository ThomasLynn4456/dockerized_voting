import { useState } from "react";
import LineReveal from "./LineReveal";
import PhotoReveal from "./PhotoReveal";
import { DEFAULT_BALLOT_HEADER } from "../utils/ballotAppearance";
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource-variable/space-grotesk/wght.css";

export default function BallotHeader({ settings = DEFAULT_BALLOT_HEADER, status, preview }) {
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const Heading = preview ? "h3" : "h1";
  const logoUrl = settings.logoUrl !== failedLogoUrl ? settings.logoUrl : null;

  return (
    <header className="ballot-title-area">
      <div className="ballot-title-content" data-layout={settings.layout} data-font={settings.font}
        style={{ "--ballot-title-size": `${settings.fontSize}px` }}>
        <div className="ballot-logo" data-placeholder={!logoUrl} aria-hidden="true">
          {logoUrl ? <PhotoReveal src={logoUrl} alt="" onError={() => setFailedLogoUrl(logoUrl)} /> : <span>MTU</span>}
        </div>
        <LineReveal as={Heading} enabled={!preview} className="ballot-event-title">{settings.title.trim() || DEFAULT_BALLOT_HEADER.title}</LineReveal>
      </div>
      {status && <div className="ballot-status">{status}</div>}
    </header>
  );
}

import FullscreenHomeGallery from "../FullscreenHomeGallery";
import "./hanging-glass-gallery.css";

// Keep the existing accessible home-gallery implementation and its WebGL fallback
// as the single source of behavior; this UI entry adapts its public component API.
export default function HangingGlassGallery({ images = [], theme, decorationId, onSignOut }) {
  return (
    <FullscreenHomeGallery
      className="hanging-glass-gallery"
      photos={images}
      decorationId={decorationId ?? theme?.decorationId}
      onSignOut={onSignOut}
    />
  );
}

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import HangingGlassGallery from "../components/ui/hanging-glass-gallery";
import { VoterDialog } from "../components/VoterLayout";
import { fetchHomeGallery, HOME_GALLERY_CHANNEL } from "../services/homeGallery";
import { useLiveRefresh } from "../utils/liveRefresh";
import { fetchCurrentStudent, logoutStudent } from "../utils/studentSession";
import campus from "./img/images.jpg";
import "./VoterPages.css";

const EMPTY_GALLERY = [];
const campusGallery = [{ src: campus, alt: "Mandalay Technological University campus" }];

export default function Home({ decorationId, theme }) {
  const navigate = useNavigate();
  const [sessionError, setSessionError] = useState("");
  const [showLogout, setShowLogout] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [homeGallery, setHomeGallery] = useState(null);

  const [galleryError, setGalleryError] = useState(false);
  const refreshGallery = useLiveRefresh(async (signal) => {
    try {
      const photos = await fetchHomeGallery(signal);
      if (!signal.aborted) setGalleryError(false);
      if (!signal.aborted) setHomeGallery((current) =>
        current?.length === photos.length && current.every((photo, index) =>
          photo.src === photos[index].src && photo.alt === photos[index].alt) ? current : photos);
    } catch {
      if (!signal.aborted || signal.reason?.name === "TimeoutError") setGalleryError(true);
    }
  }, { interval: 30_000, channelName: HOME_GALLERY_CHANNEL });

  useEffect(() => {
    let active = true;
    fetchCurrentStudent()
      .then((current) => {
        if (!active) return;
        if (!current) {
          navigate("/welcome", { replace: true });
          return;
        }
      })
      .catch(() => {
        if (active) setSessionError("Could not load your session. Refresh the page to try again.");
      });
    return () => { active = false; };
  }, [navigate]);

  async function handleLogout() {
    setSigningOut(true);
    setLogoutError("");
    try {
      await logoutStudent();
      navigate("/welcome", { replace: true });
    } catch {
      setLogoutError("Could not sign out. Please try again.");
      setSigningOut(false);
    }
  }

  const photos = homeGallery === null ? EMPTY_GALLERY : homeGallery.length ? homeGallery : campusGallery;

  return (
    <div className="voter-page">
      <main className="fullscreen-home">
        <HangingGlassGallery images={photos} decorationId={decorationId} theme={theme}
          onSignOut={() => { setLogoutError(""); setShowLogout(true); }} />
        {galleryError && homeGallery === null && <div className="home-session-notice" role="alert">Photos couldn’t load. <button type="button" onClick={refreshGallery}>Retry gallery</button></div>}
        {sessionError && <p className="home-session-notice" role="alert">{sessionError}</p>}
      </main>
      {showLogout && (
        <VoterDialog
          title="Sign out?"
          cancelLabel="Stay signed in"
          confirmLabel={signingOut ? "Signing out…" : "Sign out"}
          onClose={() => setShowLogout(false)}
          onConfirm={handleLogout}
          busy={signingOut}
          error={logoutError}
        >
          Next time you sign in, you’ll need to verify your account again.
        </VoterDialog>
      )}
    </div>
  );
}

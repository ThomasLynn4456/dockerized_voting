import HomeDecoration from "./HomeDecoration";
import { getHomeDecoration } from "../utils/ballotAppearance";
import "./ExhibitionPage.css";

// Home owns its full-screen room. About and the admin workspace stay unchanged.
const exhibitionRoutes = new Set([
  "/", "/welcome", "/login", "/boy", "/girl", "/result", "/teacher-vote",
  "/student/boy", "/student/girl", "/student/result",
]);

export default function ExhibitionPage({ path, presetId, children }) {
  const preset = getHomeDecoration(presetId);
  const active = exhibitionRoutes.has(path) && preset.id !== "none";

  // Keep the route subtree mounted when an admin publishes or clears a room.
  return (
    <div className={`exhibition-page${active ? " has-exhibition" : ""}`}>
      {active && <div className="exhibition-page-backdrop" aria-hidden="true">
        <HomeDecoration presetId={preset.id} />
      </div>}
      <div className="exhibition-page-content">{children}</div>
    </div>
  );
}

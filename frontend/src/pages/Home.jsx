import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { VoterDialog, VotingStatus } from "../components/VoterLayout";
import ViewportSection from "../components/ViewportSection";
import { ballotThemeStyle } from "../utils/ballotAppearance";
import { fetchCurrentStudent, logoutStudent } from "../utils/studentSession";
import { useVotingSchedule, useVotingCountdown } from "../utils/votingTime";
import campus from "./img/images.jpg";
import "./VoterPages.css";

const divisions = [
  { path: "/boy", name: "Boy candidates", style: "sage" },
  { path: "/girl", name: "Girl candidates", style: "lavender" },
];

export default function Home({ theme }) {
  const navigate = useNavigate();
  const [student, setStudent] = useState(null);
  const [sessionError, setSessionError] = useState("");
  const [showLogout, setShowLogout] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const { schedule } = useVotingSchedule(Boolean(student));
  const { countdown, isVotingClosed } = useVotingCountdown(schedule);

  useEffect(() => {
    let active = true;
    fetchCurrentStudent()
      .then((current) => {
        if (!active) return;
        if (!current) {
          navigate("/welcome", { replace: true });
          return;
        }
        setStudent(current);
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

  const titleCount = student?.votedTitles?.length ?? 0;

  return (
    <div className="voter-page student-home">
      <main className="voter-width voter-main">
        {student ? (
          <>
            <section className="voter-home-hero" style={theme ? ballotThemeStyle(theme) : undefined}
              data-ballot-theme={theme?.id}>
              <div className="voter-home-hero-copy voter-intro-text">
                <VotingStatus closed={isVotingClosed} countdown={countdown} schedule={schedule} />
                <h1>Student voting</h1>
                <p>{!schedule || isVotingClosed ? "Browse both ballots to meet the candidates." : "Meet the candidates and cast one vote per title."}</p>
              </div>
              <img src={campus} alt="Mandalay Technological University campus" decoding="async" />
            </section>

            <ViewportSection className="voter-home-ballots" aria-labelledby="student-ballots-heading">
              <h2 id="student-ballots-heading">Choose a ballot</h2>
              <div className="voter-division-grid">
                {divisions.map(({ path, name, style }) => (
                  <Link className={`voter-division is-${style}`} to={path} key={path}>
                    <span className="voter-division-icon" aria-hidden="true"><span /></span>
                    <span><strong>{name}</strong><small>View ballot</small></span>
                    <span className="voter-division-arrow" aria-hidden="true">→</span>
                  </Link>
                ))}
              </div>
            </ViewportSection>

            <ViewportSection className="voter-account voter-reveal-card" aria-label="Student account">
              <div className="voter-account-identity">
                <strong>Verified student</strong>
              </div>
              <p className="voter-account-progress">
                {student.hasVoted ? "All votes submitted" : titleCount ? `Votes submitted for ${titleCount} ${titleCount === 1 ? "title" : "titles"}` : "No votes submitted yet"}
              </p>
              <button className="voter-button is-secondary" type="button" onClick={() => { setLogoutError(""); setShowLogout(true); }}>
                Sign out
              </button>
            </ViewportSection>
          </>
        ) : (
          <p className="voter-empty" role={sessionError ? "alert" : "status"}>{sessionError || "Loading your student session…"}</p>
        )}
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

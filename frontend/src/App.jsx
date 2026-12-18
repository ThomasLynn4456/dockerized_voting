import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";

import Navbar from "./components/Navbar";
import RequireAdmin from "./components/RequireAdmin";
import ExhibitionPage from "./components/ExhibitionPage";
import { ballotThemeStyle } from "./utils/ballotAppearance";
import usePublishedBallotTheme from "./utils/usePublishedBallotTheme";

import Welcome from "./pages/Welcome";
import "./Responsive.css";
import "./components/PublicCopy.css";

import Home from "./pages/Home";
const Login = lazy(() => import("./pages/Login"));
const StudentBallot = lazy(() => import("./pages/StudentBallot"));
const About = lazy(() => import("./pages/About"));
const Result = lazy(() => import("./pages/Result"));
const TeacherVotePage = lazy(() => import("./pages/TeacherVotePage"));
const Dashboard = lazy(() => import("./pages/Dashboard"));

function AppContent() {
    const location = useLocation();

    const hideNavbarOn = ["/", "/welcome", "/login", "/dashboard", "/teacher-vote"];
    const path = location.pathname.toLowerCase().replace(/\/$/, "") || "/";
    const showNavbar = !hideNavbarOn.includes(path);
    const { theme, navbarColor, ballotHeader, homeDecorationId } = usePublishedBallotTheme();

    return (
        <div className="site-shell" data-ballot-theme={theme.id} style={ballotThemeStyle(theme)}>
            <ExhibitionPage path={path} presetId={homeDecorationId}>
                <Suspense fallback={<main className="route-loading" role="status">Loading page…</main>}>
                    <Routes>
                        {/* Public pages */}
                        <Route path="/" element={<Welcome />} />
                        <Route path="/welcome" element={<Welcome resumeSession />} />
                        <Route path="/about" element={<About />} />
                        <Route path="/login" element={<Login />} />

                        {/* Student isolated area */}
                        <Route path="/home" element={<Home decorationId={homeDecorationId} theme={theme.colors} />} />
                        <Route path="/student" element={<Home decorationId={homeDecorationId} theme={theme.colors} />} />

                        <Route path="/boy" element={<StudentBallot key="male" division="male" ballotHeader={ballotHeader} />} />
                        <Route path="/student/boy" element={<StudentBallot key="male" division="male" ballotHeader={ballotHeader} />} />

                        <Route path="/girl" element={<StudentBallot key="female" division="female" ballotHeader={ballotHeader} />} />
                        <Route path="/student/girl" element={<StudentBallot key="female" division="female" ballotHeader={ballotHeader} />} />

                        <Route path="/result" element={<Result />} />
                        <Route path="/student/result" element={<Result />} />

                        {/* Other pages */}
                        <Route path="/dashboard" element={
                            <RequireAdmin>
                                <Suspense fallback={<main className="route-loading" role="status">Loading dashboard…</main>}>
                                    <Dashboard />
                                </Suspense>
                            </RequireAdmin>
                        } />
                        <Route path="/teacher-vote" element={<TeacherVotePage />} />

                        {/* Fallback route */}
                        <Route path="*" element={<Navigate to="/welcome" replace />} />
                    </Routes>
                </Suspense>
            </ExhibitionPage>

            {showNavbar && <Navbar color={navbarColor} />}
        </div>
    );
}

function App() {
    return (
        <BrowserRouter>
            <AppContent />
        </BrowserRouter>
    );
}

export default App;

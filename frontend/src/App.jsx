import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";

import Navbar from "./components/Navbar";
import RequireAdmin from "./components/RequireAdmin";
import usePublishedBallotTheme from "./utils/usePublishedBallotTheme";

import Welcome from "./pages/Welcome";
import "./Responsive.css";

const Home = lazy(() => import("./pages/Home"));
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
    const { theme, navbarColor, ballotHeader, themeError, retryTheme } = usePublishedBallotTheme(showNavbar ? path : null);

    return (
        <>
            <Suspense fallback={<main className="route-loading" role="status">Loading page…</main>}>
                <Routes>
                    {/* Public pages */}
                    <Route path="/" element={<Welcome />} />
                    <Route path="/welcome" element={<Welcome resumeSession />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/login" element={<Login />} />

                    {/* Student isolated area */}
                    <Route path="/home" element={<Home theme={theme} />} />
                    <Route path="/student" element={<Home theme={theme} />} />

                    <Route path="/boy" element={<StudentBallot key="male" division="male" theme={theme} ballotHeader={ballotHeader} themeError={themeError} retryTheme={retryTheme} />} />
                    <Route path="/student/boy" element={<StudentBallot key="male" division="male" theme={theme} ballotHeader={ballotHeader} themeError={themeError} retryTheme={retryTheme} />} />

                    <Route path="/girl" element={<StudentBallot key="female" division="female" theme={theme} ballotHeader={ballotHeader} themeError={themeError} retryTheme={retryTheme} />} />
                    <Route path="/student/girl" element={<StudentBallot key="female" division="female" theme={theme} ballotHeader={ballotHeader} themeError={themeError} retryTheme={retryTheme} />} />

                    <Route path="/result" element={<Result theme={theme} />} />
                    <Route path="/student/result" element={<Result theme={theme} />} />

                    {/* Other pages */}
                    <Route path="/dashboard" element={
                        <RequireAdmin>
                            <Suspense fallback={<main className="voter-main voter-width" role="status">Loading dashboard…</main>}>
                                <Dashboard />
                            </Suspense>
                        </RequireAdmin>
                    } />
                    <Route path="/teacher-vote" element={<TeacherVotePage />} />

                    {/* Fallback route */}
                    <Route path="*" element={<Navigate to="/welcome" replace />} />
                </Routes>
            </Suspense>

            {showNavbar && <Navbar theme={theme} color={navbarColor} />}
        </>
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

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import LineReveal from "../components/LineReveal";
import api from "../services/api";
import { loginErrorMessage, loginRetryDelay, loginWaitLabel, readLoginCooldown, saveLoginCooldown } from "../utils/loginFeedback";
import "./Auth.css";

function Login() {
    const navigate = useNavigate();
    const { state } = useLocation();
    const sessionEnded = state?.adminSessionEnded === true;
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [message, setMessage] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [retryAt, setRetryAt] = useState(() => {
        try { return readLoginCooldown(window.sessionStorage); }
        catch { return 0; }
    });
    const [now, setNow] = useState(Date.now);
    const secondsRemaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
    const coolingDown = secondsRemaining > 0;

    useEffect(() => {
        try { saveLoginCooldown(window.sessionStorage, retryAt); }
        catch { /* Storage can be disabled by the browser. */ }
        if (!retryAt) return;
        const tick = () => {
            const currentTime = Date.now();
            setNow(currentTime);
            if (currentTime >= retryAt) setRetryAt(0);
        };
        tick();
        const timer = window.setInterval(tick, 1000);
        window.addEventListener("focus", tick);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", tick);
        };
    }, [retryAt]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (submitting || retryAt > Date.now()) return;
        setMessage("");

        const errors = {};
        if (!username.trim()) errors.username = "Enter your username or email.";
        if (!password.trim()) errors.password = "Enter your password.";
        setFieldErrors(errors);
        if (errors.username || errors.password) {
            event.currentTarget.elements.namedItem(errors.username ? "username" : "password").focus();
            return;
        }

        setSubmitting(true);
        try {
            await api.post("/auth/login", {
                email: username.trim(),
                password,
            });

            if (sessionEnded) navigate("/dashboard", { replace: true });
            else window.location.replace("/dashboard");
        } catch (error) {
            const delay = loginRetryDelay(error);
            if (delay > 0) {
                const currentTime = Date.now();
                setNow(currentTime);
                setRetryAt(currentTime + delay);
            } else {
                setMessage(loginErrorMessage(error));
            }
            setSubmitting(false);
        }
    };

    return (
        <main className="auth-page">

            <div className="auth-card">

                <LineReveal as="p" className="site-eyebrow">MTU Science and Tech Club</LineReveal>
                <LineReveal as="h1">Admin Login</LineReveal>

                <form onSubmit={handleSubmit} noValidate aria-busy={submitting}>
                    {sessionEnded && <p className="auth-session-note" role="status">Your admin session ended. Sign in again to continue.</p>}
                    {message && <div className="auth-error" role="alert">{message}</div>}
                    {coolingDown && (
                        <div className="auth-cooldown" id="login-cooldown">
                            <p className="auth-cooldown-title" role="alert">Too many login attempts</p>
                            <p>Please wait before signing in again.</p>
                            <p role="timer" aria-live="off">Try again in <strong>{loginWaitLabel(secondsRemaining)}</strong></p>
                        </div>
                    )}

                    <div className="form-group">
                        <label htmlFor="username">
                            Username
                        </label>

                        <input
                            id="username"
                            name="username"
                            type="text"
                            value={username}
                            onChange={(event) => {
                                setUsername(event.target.value);
                                setFieldErrors(current => ({ ...current, username: "" }));
                                setMessage("");
                            }}
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck="false"
                            inputMode="text"
                            autoComplete="username"
                            disabled={submitting}
                            aria-invalid={Boolean(fieldErrors.username)}
                            aria-describedby={fieldErrors.username ? "username-error" : undefined}
                            required
                        />
                        {fieldErrors.username && <p className="auth-field-error" id="username-error" role="alert">{fieldErrors.username}</p>}
                    </div>

                    <div className="form-group">
                        <label htmlFor="password">
                            Password
                        </label>

                        <input
                            id="password"
                            name="password"
                            type="password"
                            value={password}
                            onChange={(event) => {
                                setPassword(event.target.value);
                                setFieldErrors(current => ({ ...current, password: "" }));
                                setMessage("");
                            }}
                            autoComplete="current-password"
                            disabled={submitting}
                            aria-invalid={Boolean(fieldErrors.password)}
                            aria-describedby={fieldErrors.password ? "password-error" : undefined}
                            required
                        />
                        {fieldErrors.password && <p className="auth-field-error" id="password-error" role="alert">{fieldErrors.password}</p>}
                    </div>

                    <button
                        type="submit"
                        className="signin-action"
                        disabled={submitting || coolingDown}
                        aria-describedby={coolingDown ? "login-cooldown" : undefined}
                    >
                        {submitting ? "Signing in…" : coolingDown ? `Try again in ${loginWaitLabel(secondsRemaining)}` : "Login"}
                    </button>

                </form>
                <Link className="auth-back" to="/"><span aria-hidden="true">←</span> Student sign-in</Link>

            </div>

        </main>
    );
}

export default Login;

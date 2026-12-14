import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { loginErrorMessage, loginRetryDelay, loginWaitLabel, readLoginCooldown, saveLoginCooldown } from "../utils/loginFeedback";
import "./Auth.css";

function Login() {
    const navigate = useNavigate();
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

            setUsername("");
            setPassword("");
            navigate("/dashboard");
        } catch (error) {
            const delay = loginRetryDelay(error);
            if (delay > 0) {
                const currentTime = Date.now();
                setNow(currentTime);
                setRetryAt(currentTime + delay);
            } else {
                setMessage(loginErrorMessage(error));
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="auth-page">

            <div className="auth-card">

                <p className="auth-brand">MTU Science And Tech Club</p>
                <h1>Admin Login</h1>

                <p className="auth-subtitle">
                    Welcome back! Please login to your account.
                </p>

                <form onSubmit={handleSubmit} noValidate aria-busy={submitting}>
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
                            placeholder="Enter your username"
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
                            placeholder="Enter your password"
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
                        className={`auth-button${coolingDown ? " auth-button-cooldown" : ""}`}
                        disabled={submitting || coolingDown}
                        aria-describedby={coolingDown ? "login-cooldown" : undefined}
                    >
                        {submitting ? "Signing in…" : coolingDown ? `Try again in ${loginWaitLabel(secondsRemaining)}` : "Login"}
                    </button>

                </form>

            </div>

        </main>
    );
}

export default Login;

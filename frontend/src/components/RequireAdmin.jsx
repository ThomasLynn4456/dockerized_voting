import apiFetch, { listenForAccessDenied } from "../services/apiFetch";
import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { AdminSessionContext } from "../utils/adminSession";

export default function RequireAdmin({ children }) {
    const [session, setSession] = useState(undefined);
    const [sessionEnded, setSessionEnded] = useState(false);
    const beforeSessionEnds = useRef(null);

    const registerDraft = useCallback((saveDraft) => {
        beforeSessionEnds.current = saveDraft;
        return () => { beforeSessionEnds.current = null; };
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        let checking = false;
        let redirecting = false;

        async function checkSession(initial = false) {
            if (checking || redirecting) return;
            checking = true;
            try {
                const response = await apiFetch("/api/auth/session", { cache: "no-store", signal });
                if (signal.aborted) return;
                if (initial) {
                    const account = response.ok ? await response.json() : null;
                    if (!signal.aborted) setSession(account);
                } else if (response.status === 401 || response.status === 403) {
                    beforeSessionEnds.current?.();
                    redirecting = true;
                    setSessionEnded(true);
                    setSession(null);
                }
            } catch {
                if (initial && !signal.aborted) setSession(null);
            } finally {
                checking = false;
            }
        }

        checkSession(true);
        const recheckSession = () => { void checkSession(); };
        const unsubscribe = listenForAccessDenied(recheckSession);
        window.addEventListener("focus", recheckSession);
        return () => {
            unsubscribe();
            window.removeEventListener("focus", recheckSession);
            controller.abort();
        };
    }, []);

    if (session === undefined) {
        return <main className="route-loading" role="status">Checking administrator session…</main>;
    }

    if (!session) return <Navigate to="/login" replace state={sessionEnded ? { adminSessionEnded: true } : undefined} />;

    return <AdminSessionContext.Provider value={{ email: session.email, registerDraft }}>{children}</AdminSessionContext.Provider>;
}

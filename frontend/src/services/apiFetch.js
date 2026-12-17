let csrfPromise;
const accessDeniedListeners = new Set();

export function listenForAccessDenied(listener) {
    accessDeniedListeners.add(listener);
    return () => accessDeniedListeners.delete(listener);
}

function reportAccessDenied(url, response) {
    if (url !== "/api/auth/session" && (response.status === 401 || response.status === 403)) {
        for (const listener of accessDeniedListeners) listener();
    }
    return response;
}

function csrfToken() {
    if (!csrfPromise) {
        csrfPromise = fetch("/api/auth/csrf", { credentials: "include", cache: "no-store" })
            .then(async response => {
                if (!response.ok) {
                    const data = await response.json().catch(() => null);
                    const error = new Error(data?.message || "Could not start a secure session. Please try again.");
                    error.response = { status: response.status, data, headers: response.headers };
                    throw error;
                }
                const data = await response.json();
                if (!data.token || !data.headerName) throw new Error("Invalid security token response.");
                return data;
            })
            .catch(error => {
                csrfPromise = undefined;
                throw error;
            });
    }
    return csrfPromise;
}

export default async function apiFetch(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const settings = { credentials: "include", ...options };
    if (["GET", "HEAD", "OPTIONS"].includes(method)) return reportAccessDenied(url, await fetch(url, settings));

    const send = async () => {
        const csrf = await csrfToken();
        const headers = new Headers(options.headers);
        headers.set(csrf.headerName, csrf.token);
        return fetch(url, { ...settings, headers });
    };

    let response = await send();
    if (response.status === 403) {
        const error = await response.clone().json().catch(() => null);
        if (error?.code === "INVALID_CSRF_TOKEN") {
            // A rejected CSRF request never reached the controller; retry once with a fresh session token.
            csrfPromise = undefined;
            response = await send();
        }
    }
    return reportAccessDenied(url, response);
}

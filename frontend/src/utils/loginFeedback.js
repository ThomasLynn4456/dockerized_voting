export const LOGIN_COOLDOWN_KEY = "univote_admin_login_retry_at";

export function loginErrorMessage(error) {
    const status = error.response?.status;
    if (status === 401) return "Incorrect username or password. Please try again.";
    if (status === 429) return "Too many login attempts. Please wait before trying again.";
    if (status >= 500) return "The login service is temporarily unavailable. Please try again shortly.";
    if (!status) {
        return error instanceof SyntaxError
            ? "The login service returned an unexpected response. Please try again."
            : "Could not connect to the login service. Check your connection and try again.";
    }

    const data = error.response.data;
    const message = typeof data === "string" ? data : data?.message;
    return status === 400 && typeof message === "string" && message.trim() && !message.includes("<")
        ? message
        : "Unable to sign in. Please refresh the page and try again.";
}

export function loginRetryDelay(error, now = Date.now()) {
    if (error.response?.status !== 429) return 0;
    const header = error.response.headers?.get?.("Retry-After");
    if (header?.trim()) {
        const seconds = Number(header);
        if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
        const deadline = Date.parse(header);
        if (Number.isFinite(deadline)) return Math.max(0, deadline - now);
    }
    const seconds = error.response.data?.retryAfter;
    if ((typeof seconds === "number" || typeof seconds === "string") && String(seconds).trim()
            && Number.isFinite(Number(seconds)) && Number(seconds) >= 0) {
        return Math.ceil(Number(seconds) * 1000);
    }
    return 60_000;
}

export function loginWaitLabel(seconds) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function readLoginCooldown(storage, now = Date.now()) {
    try {
        const deadline = Number(storage.getItem(LOGIN_COOLDOWN_KEY));
        return Number.isFinite(deadline) && deadline > now ? deadline : 0;
    } catch {
        return 0;
    }
}

export function saveLoginCooldown(storage, deadline) {
    try {
        if (deadline > 0) storage.setItem(LOGIN_COOLDOWN_KEY, String(deadline));
        else storage.removeItem(LOGIN_COOLDOWN_KEY);
    } catch {
        // Server-side limits still apply when browser storage is unavailable.
    }
}

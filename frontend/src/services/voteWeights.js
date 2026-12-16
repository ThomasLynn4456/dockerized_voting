import apiFetch from "./apiFetch";

const endpoint = "/api/titles/vote-weights";

export async function fetchVoteWeights(signal) {
    const response = await apiFetch(endpoint, { cache: "no-store", signal });
    if (!response.ok) throw new Error("Could not load the saved vote weights.");
    return response.json();
}

export async function saveVoteWeights(change) {
    const response = await apiFetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
    });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message || "Could not save vote weights. Try again.");
    }
    return response.json();
}

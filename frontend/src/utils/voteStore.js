const STORAGE_KEY = "gp3-vote-counts";

const normalizeVoteData = (rawData = {}) => {
    const normalized = {
        student: rawData.student || rawData.boy || {},
        teacher: rawData.teacher || rawData.girl || {},
    };

    return normalized;
};

const readStorage = () => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? normalizeVoteData(JSON.parse(raw)) : { student: {}, teacher: {} };
    } catch {
        return { student: {}, teacher: {} };
    }
};

const writeStorage = (data) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
};

export const getVoteCountsByPage = (pageKey) => {
    const data = readStorage();
    const normalizedKey = pageKey === "boy" ? "student" : pageKey === "girl" ? "teacher" : pageKey;
    return data[normalizedKey] || {};
};

export const getAllVoteTotals = () => {
    const data = readStorage();
    const totals = {
        student: 0,
        teacher: 0,
    };

    Object.values(data.student || {}).forEach((count) => {
        totals.student += Number(count || 0);
    });

    Object.values(data.teacher || {}).forEach((count) => {
        totals.teacher += Number(count || 0);
    });

    return totals;
};

export const recordVote = (pageKey, candidateId) => {
    const data = readStorage();
    const normalizedKey = pageKey === "boy" ? "student" : pageKey === "girl" ? "teacher" : pageKey;
    const pageVotes = data[normalizedKey] || {};
    const candidateKey = String(candidateId);

    pageVotes[candidateKey] = (Number(pageVotes[candidateKey]) || 0) + 1;

    data[normalizedKey] = pageVotes;
    writeStorage(data);
};

export const resetVoteData = () => {
    const cleared = { student: {}, teacher: {} };
    writeStorage(cleared);
    return cleared;
};

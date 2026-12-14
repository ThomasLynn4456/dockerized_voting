export function buildDashboardResults(titles, candidates, publishedResults, weights) {
    const leaders = [];
    const rankings = [];
    const winners = new Map(publishedResults.map(result => [result.title.toLowerCase(), result.candidateId]));
    const publishedIds = new Set(winners.values());

    for (const title of titles) {
        const name = title.name;
        const key = name.toLowerCase();
        const rows = [];
        for (const candidate of candidates) {
            const assigned = candidate.titles?.find(titleName => titleName.toLowerCase() === key);
            if (!assigned) continue;
            rows.push({
                title: name, gender: title.gender, candidateId: candidate.id,
                candidateName: candidate.name, candidateNo: candidate.no,
                studentVotes: Number(candidate.titleStudentVoteCounts?.[assigned] || 0),
                teacherVotes: Number(candidate.titleTeacherVoteCounts?.[assigned] || 0),
            });
        }
        const students = rows.reduce((sum, row) => sum + row.studentVotes, 0);
        const teachers = rows.reduce((sum, row) => sum + row.teacherVotes, 0);
        for (const row of rows) {
            row.totalVotes = row.studentVotes + row.teacherVotes;
            row.totalPercentage = (students ? row.studentVotes / students * weights.student : 0)
                + (teachers ? row.teacherVotes / teachers * weights.teacher : 0);
        }
        const compareScores = (a, b) => {
            const delta = b.totalPercentage - a.totalPercentage;
            if (Math.abs(delta) > 0.000001) return delta;
            return weights.teacher === 50 ? b.teacherVotes - a.teacherVotes : 0;
        };
        rows.sort((a, b) => compareScores(a, b) || a.candidateNo - b.candidateNo);
        let rank = 1;
        rows.forEach((row, index) => {
            if (index && compareScores(rows[index - 1], row)) rank = index + 1;
            rankings.push({ ...row, rank });
        });

        const winner = winners.get(key);
        const eligible = rows.filter(row => !publishedIds.has(row.candidateId));
        const top = winner != null
            ? rows.filter(row => row.candidateId === winner)
            : eligible.filter(row => compareScores(eligible[0], row) === 0);
        if (top.length) {
            leaders.push(...top.map(row => ({
                ...row, leaderName: row.candidateName, isAddedToResult: winner != null,
            })));
        } else {
            leaders.push({ title: name, candidateNo: "—", leaderName: winner != null ? "Published candidate" : "No eligible candidate",
                studentVotes: 0, teacherVotes: 0, totalPercentage: 0, isAddedToResult: winner != null });
        }
    }
    return { leaders, rankings };
}

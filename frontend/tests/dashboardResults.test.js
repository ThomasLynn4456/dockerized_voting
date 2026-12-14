import test from "node:test";
import assert from "node:assert/strict";
import { buildDashboardResults } from "../src/utils/dashboardResults.js";

const titles = [{name: "King"}, {name: "Smart"}];
const candidates = [1, 2].map(id => ({
    id, name: "Candidate " + id, no: id, titles: ["King", "Smart"],
    titleStudentVoteCounts: {King: 1, Smart: 1},
    titleTeacherVoteCounts: {King: 0, Smart: 0},
}));
const weights = {student: 50, teacher: 50};

test("an unpublished tie keeps both candidates eligible for both titles", () => {
    const {leaders, rankings} = buildDashboardResults(titles, candidates, [], weights);
    assert.deepEqual(leaders.map(row => row.candidateId), [1, 2, 1, 2]);
    assert.ok(rankings.every(row => row.rank === 1 && row.totalPercentage === 25));
});

test("a published winner appears only on their own title", () => {
    const published = [{title: "Smart", candidateId: 1}];
    const {leaders, rankings} = buildDashboardResults(titles, candidates, published, weights);
    assert.deepEqual(leaders.map(row => [row.title, row.candidateId, row.isAddedToResult]),
        [["King", 2, false], ["Smart", 1, true]]);
    assert.deepEqual(rankings.map(row => [row.title, row.candidateId, row.totalVotes]),
        [["King", 1, 1], ["King", 2, 1], ["Smart", 1, 1], ["Smart", 2, 1]]);
});

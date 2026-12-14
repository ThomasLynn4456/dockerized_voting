function groupTitles(titles) {
    const groups = new Map();
    for (const title of titles) {
        const gender = String(title.gender || "").trim().toLowerCase();
        const division = gender === "male" ? "Male" : gender === "female" ? "Female" : "Other";
        if (!groups.has(division)) groups.set(division, []);
        groups.get(division).push(title);
    }
    return ["Male", "Female", "Other"].filter(division => groups.has(division))
        .map(division => ({ division, titles: groups.get(division) }));
}

export default function CategoryVoteTables({ titles, rows, leaders, onPublish, onRemove, onAddTitle, loading }) {
    if (loading) {
        return <p className="votes-empty" role="status">Loading candidate votes…</p>;
    }
    if (!titles.length) {
        return (
            <div className="votes-empty">
                <p>Add an election title to start tracking votes.</p>
                <button type="button" className="text-action" onClick={onAddTitle}>Add title →</button>
            </div>
        );
    }

    return (
        <div className="vote-divisions">
            {groupTitles(titles).map(group => (
                <section className="vote-division" key={group.division}
                    aria-label={`${group.division} division votes`}>
                    <header className="division-heading">
                        <h3>{group.division} division</h3>
                        <span>{group.titles.length} {group.titles.length === 1 ? "category" : "categories"}</span>
                    </header>
                    <div className="category-vote-list">
                        {group.titles.map((title, index) => {
                            const candidates = rows.filter(row => row.title === title.name);
                            const categoryLeaders = leaders.filter(row => row.title === title.name);
                            const published = categoryLeaders.some(row => row.isAddedToResult);
                            const totals = candidates.reduce((sum, row) => ({
                                student: sum.student + row.studentVotes,
                                teacher: sum.teacher + row.teacherVotes,
                                total: sum.total + row.totalVotes,
                            }), { student: 0, teacher: 0, total: 0 });

                            return (
                                <article className="category-vote-card" data-tone={index % 3} key={title.id}>
                                    <header className="category-vote-heading">
                                        <div>
                                            <h4>{title.name}</h4>
                                            <p>{candidates.length} {candidates.length === 1 ? "candidate" : "candidates"} · {totals.total.toLocaleString()} {totals.total === 1 ? "vote" : "votes"}</p>
                                        </div>
                                        {published && <span className="winner-status">Winner published</span>}
                                    </header>
                                    <div className="category-table-scroll" tabIndex={0} role="region"
                                        aria-label={`${title.name} vote table`}>
                                        <table className="category-vote-table" aria-label={`${title.name} candidate votes`}>
                                            <thead>
                                                <tr>
                                                    <th scope="col">Rank</th>
                                                    <th scope="col">Candidate</th>
                                                    <th scope="col">Student votes</th>
                                                    <th scope="col">Teacher votes</th>
                                                    <th scope="col">Total votes</th>
                                                    <th scope="col">Weighted score</th>
                                                    <th scope="col">Result</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {candidates.length === 0 && (
                                                    <tr>
                                                        <td colSpan="7" className="category-empty">No candidates assigned to this category yet.</td>
                                                    </tr>
                                                )}
                                                {candidates.map(row => {
                                                    const leader = categoryLeaders.find(item => item.candidateId === row.candidateId);
                                                    const isPublished = Boolean(leader?.isAddedToResult);
                                                    return (
                                                        <tr key={row.candidateId} data-winner={isPublished}>
                                                            <td><span className="candidate-rank">{row.rank}</span></td>
                                                            <th scope="row">
                                                                <div className="vote-candidate">
                                                                    <span className="candidate-ballot-number">No. {row.candidateNo ?? "—"}</span>
                                                                    <strong>{row.candidateName}</strong>
                                                                    {isPublished && <span className="row-winner">Published winner</span>}
                                                                </div>
                                                            </th>
                                                            <td>{row.studentVotes.toLocaleString()}</td>
                                                            <td>{row.teacherVotes.toLocaleString()}</td>
                                                            <td><strong className="candidate-vote-total">{row.totalVotes.toLocaleString()}</strong></td>
                                                            <td>
                                                                <div className="candidate-score">
                                                                    <strong>{row.totalPercentage.toFixed(1)}%</strong>
                                                                    <span className="candidate-score-track" aria-hidden="true">
                                                                        <span style={{ width: `${Math.min(100, Math.max(0, row.totalPercentage))}%` }} />
                                                                    </span>
                                                                </div>
                                                            </td>
                                                            <td>
                                                                {isPublished ? (
                                                                    <button type="button" className="secondary-button"
                                                                        aria-label={`Unpublish ${title.name} winner`}
                                                                        onClick={() => onRemove(row)}>Unpublish</button>
                                                                ) : !published && leader ? (
                                                                    <button type="button" className="primary-button"
                                                                        aria-label={`Publish ${row.candidateName} for ${title.name}`}
                                                                        onClick={() => onPublish(row)}>Publish winner</button>
                                                                ) : <span className="no-result-action">—</span>}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                            {candidates.length > 0 && (
                                                <tfoot>
                                                    <tr>
                                                        <th scope="row" colSpan="2">Category total</th>
                                                        <td>{totals.student.toLocaleString()}</td>
                                                        <td>{totals.teacher.toLocaleString()}</td>
                                                        <td>{totals.total.toLocaleString()}</td>
                                                        <td colSpan="2" />
                                                    </tr>
                                                </tfoot>
                                            )}
                                        </table>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>
            ))}
        </div>
    );
}

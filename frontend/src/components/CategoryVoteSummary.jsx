const formatVotes = new Intl.NumberFormat();

export default function CategoryVoteSummary({ categories, totals, error, onRetry }) {
    return (
        <section className="dashboard-workspace-card" aria-labelledby="category-vote-summary-title">
            <div className="panel-heading-row">
                <div>
                    <h2 id="category-vote-summary-title">Category vote totals</h2>
                    <p>Votes cast before weighting.</p>
                </div>
            </div>

            {error && (
                <div className="category-summary-notice">
                    <p role="status">{categories
                        ? "Couldn’t refresh the vote totals. Showing the last counts."
                        : "Couldn’t load the vote totals."}</p>
                    <button type="button" className="secondary-button" onClick={onRetry}>Retry vote totals</button>
                </div>
            )}
            {!categories && !error && <p role="status">Loading category vote totals…</p>}
            {categories?.length === 0 && <p>No voting categories yet.</p>}

            {categories?.length > 0 && (
                <div className="category-summary-scroll" tabIndex={0} role="region" aria-label="Vote totals table">
                    <table className="category-summary-table" aria-labelledby="category-vote-summary-title">
                        <thead>
                            <tr>
                                <th scope="col">Category</th>
                                <th scope="col">Student</th>
                                <th scope="col">Teacher</th>
                                <th scope="col">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {categories.map(({ category, student, teacher, total }) => (
                                <tr key={category}>
                                    <th scope="row">{category}</th>
                                    <td>{formatVotes.format(student)}</td>
                                    <td>{formatVotes.format(teacher)}</td>
                                    <td>{formatVotes.format(total)}</td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th scope="row">All categories</th>
                                <td>{formatVotes.format(totals.student)}</td>
                                <td>{formatVotes.format(totals.teacher)}</td>
                                <td>{formatVotes.format(totals.total)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            )}
        </section>
    );
}

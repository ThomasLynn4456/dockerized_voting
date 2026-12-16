import { useState } from "react";
import { saveVoteWeights } from "../services/voteWeights";

export default function VoteWeightEditor({ weights, onSaved }) {
    const [studentDraft, setStudentDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const student = studentDraft ?? weights.student;
    const teacher = 100 - student;
    const changed = student !== weights.student;

    function setDraft(value) {
        setStudentDraft(value === weights.student ? null : value);
        setFeedback(null);
    }

    async function save(event) {
        event.preventDefault();
        if (!changed || saving) return;
        const form = event.currentTarget;
        const credentials = new FormData(form);
        const username = credentials.get("username").trim();
        const password = credentials.get("password");
        form.elements.namedItem("password").value = "";
        if (!username || !password.trim()) {
            setFeedback({ error: true, message: "Enter your admin username and password." });
            return;
        }
        setSaving(true);
        setFeedback(null);
        try {
            const saved = await saveVoteWeights({ student, username, password });
            onSaved(saved);
            setStudentDraft(null);
            setFeedback({ message: "Vote weights saved." });
        } catch (error) {
            setFeedback({ error: true, message: error.message || "Could not save vote weights." });
        } finally {
            setSaving(false);
        }
    }

    return (
        <form className="vote-split-editor" aria-labelledby="vote-weight-heading" onSubmit={save} aria-busy={saving}>
            <div className="split-editor-copy">
                <h2 id="vote-weight-heading">Voting influence</h2>
                <p>Saved weights · Student {weights.student}% · Teacher {weights.teacher}%</p>
                {student === 50 && <p>Equal scores favor the candidate with more teacher votes.</p>}
            </div>
            <div className="split-control">
                <label htmlFor="student-ratio">Student share</label>
                <div className="split-control-row">
                    <input id="student-ratio" type="range" min="0" max="100" value={student} disabled={saving}
                        aria-valuetext={`${student}%`} onChange={event => setDraft(Number(event.target.value))} />
                    <strong>{student}%</strong>
                </div>
            </div>
            <div className="split-control">
                <label htmlFor="teacher-ratio">Teacher share</label>
                <div className="split-control-row">
                    <input id="teacher-ratio" type="range" min="0" max="100" value={teacher} disabled={saving}
                        aria-valuetext={`${teacher}%`} onChange={event => setDraft(100 - Number(event.target.value))} />
                    <strong>{teacher}%</strong>
                </div>
            </div>
            {changed && (
                <fieldset className="weight-confirmation" disabled={saving}>
                    <legend>Confirm with your admin account</legend>
                    <label htmlFor="weight-admin-username">Username or email</label>
                    <input id="weight-admin-username" name="username" autoComplete="username" required
                        autoCapitalize="none" spellCheck={false} />
                    <label htmlFor="weight-admin-password">Password</label>
                    <input id="weight-admin-password" name="password" type="password" autoComplete="current-password" required />
                </fieldset>
            )}
            {feedback && <p className={feedback.error ? "dashboard-notice error" : "dashboard-notice success"}
                role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
            <div className="form-actions">
                <button className="primary-button" type="submit" disabled={!changed || saving}>
                    {saving ? "Saving…" : "Save vote weights"}
                </button>
                <button className="secondary-button" type="button" disabled={!changed || saving}
                    onClick={() => setDraft(weights.student)}>Discard changes</button>
            </div>
        </form>
    );
}

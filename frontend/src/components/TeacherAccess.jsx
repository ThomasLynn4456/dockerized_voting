import apiFetch from "../services/apiFetch";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
    votingSiteOrigin, teacherVotingUrl, teacherQrFilename,
    createTeacherQrImage, createTeacherQrZip, downloadQrFile,
} from "../utils/teacherQr";

const SITE_STORAGE_KEY = "univote_teacher_qr_site";

function initialSite() {
    try {
        return localStorage.getItem(SITE_STORAGE_KEY) || window.location.origin;
    } catch {
        return window.location.origin;
    }
}

function usableToken(token, now) {
    return token.active && Date.parse(token.expiresAt) > now;
}

export default function TeacherAccess({ tokens, onTokensChange }) {
    const [count, setCount] = useState("1");
    const [site, setSite] = useState(initialSite);
    const [selectedIds, setSelectedIds] = useState([]);
    const [previewId, setPreviewId] = useState(null);
    const [preview, setPreview] = useState("");
    const [previewError, setPreviewError] = useState("");
    const [operation, setOperation] = useState("");
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [now, setNow] = useState(Date.now);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    let origin = "";
    let siteError = "";
    try {
        origin = votingSiteOrigin(site);
    } catch (validationError) {
        siteError = validationError.message;
    }

    useEffect(() => {
        if (!origin) return;
        try {
            localStorage.setItem(SITE_STORAGE_KEY, origin);
        } catch {
            // The current address still works when browser storage is unavailable.
        }
    }, [origin]);

    const activeTokens = tokens.filter(token => usableToken(token, now));
    const selected = activeTokens.filter(token => selectedIds.includes(token.id));
    const previewToken = tokens.find(token => token.id === previewId) || selected[0] || activeTokens[0] || tokens[0];
    const previewValue = previewToken?.token;
    const allSelected = activeTokens.length > 0 && selected.length === activeTokens.length;
    const localOnly = origin && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);

    useEffect(() => {
        let active = true;
        setPreview("");
        setPreviewError("");
        if (origin && previewValue) {
            QRCode.toDataURL(teacherVotingUrl(origin, previewValue), {
                width: 320, margin: 4, errorCorrectionLevel: "M",
                color: { dark: "#10251f", light: "#ffffff" },
            }).then(image => {
                if (active) setPreview(image);
            }).catch(() => {
                if (active) setPreviewError("Could not prepare the QR preview. Check the site address and try again.");
            });
        }
        return () => { active = false; };
    }, [origin, previewValue]);

    const generate = async event => {
        event.preventDefault();
        if (operation) return;
        const amount = Number(count);
        if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
            setError("Choose a whole number of tokens from 1 to 100.");
            return;
        }

        setOperation("generate");
        setError("");
        setMessage("");
        try {
            const response = await apiFetch("/api/teacher/tokens/batch", {
                method: "POST", credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ count: amount }),
            });
            if (!response.ok) {
                const payload = await response.json().catch(() => null);
                throw new Error(payload?.message || "Could not generate tokens. Refresh the token list before retrying.");
            }
            const created = await response.json();
            onTokensChange(current => [...created].reverse().concat(current));
            setSelectedIds(created.map(token => token.id));
            setPreviewId(created[0].id);
            setMessage(`Generated ${created.length} ${created.length === 1 ? "token" : "tokens"}. The new QR codes are selected for download.`);
        } catch (generationError) {
            setError(generationError.message || "Could not confirm token generation. Refresh the token list before retrying.");
        } finally {
            setOperation("");
        }
    };

    const download = async (items, archive = false) => {
        if (operation || items.length === 0) return;
        setError("");
        setMessage("");
        if (!origin) {
            setError(siteError);
            return;
        }
        if (items.some(token => !usableToken(token, Date.now()))) {
            setError("Select active tokens to download.");
            return;
        }
        setOperation("download");
        setProgress(0);
        try {
            const blob = archive
                ? await createTeacherQrZip(items, origin, setProgress)
                : await createTeacherQrImage(items[0], origin);
            if (items.some(token => !usableToken(token, Date.now()))) {
                throw new Error("A selected pass expired while the download was being prepared. Select active passes and try again.");
            }
            const filename = archive
                ? `teacher-qr-codes-${new Date().toISOString().slice(0, 10)}.zip`
                : teacherQrFilename(items[0]);
            downloadQrFile(blob, filename);
            setMessage(archive ? `Downloaded ${items.length} QR images in one ZIP.` : `Downloaded pass #${items[0].id}.`);
        } catch (downloadError) {
            setError(downloadError.message || "Could not prepare the QR download. Please try again.");
        } finally {
            setOperation("");
        }
    };

    const deleteToken = async token => {
        if (operation) return;
        setOperation(`delete-${token.id}`);
        setError("");
        setMessage("");
        try {
            const response = await apiFetch(`/api/teacher/tokens/${token.id}`, {
                method: "DELETE", credentials: "include",
            });
            if (!response.ok) throw new Error("Could not delete this token. Please try again.");
            onTokensChange(current => current.filter(item => item.id !== token.id));
            setSelectedIds(current => current.filter(id => id !== token.id));
            setMessage(`Deleted pass #${token.id}.`);
        } catch (deleteError) {
            setError(deleteError.message);
        } finally {
            setOperation("");
        }
    };

    return (
        <section className="teacher-access">
            <div className="teacher-token-panel">
                <div className="teacher-token-header">
                    <div><h2>Create teacher access</h2><p>Generate a separate voting pass for each teacher. Tokens expire after 3 hours.</p></div>
                    <span className="panel-count">{activeTokens.length} active</span>
                </div>
                <form className="token-generation-form" onSubmit={generate}>
                    <div className="token-count-control">
                        <label htmlFor="teacher-token-count">Number of tokens</label>
                        <input id="teacher-token-count" type="number" min="1" max="100" step="1" required
                            value={count} disabled={Boolean(operation)} onChange={event => setCount(event.target.value)}
                            aria-describedby="token-count-help" />
                        <small id="token-count-help">1–100 per batch</small>
                    </div>
                    <button type="submit" className="primary-button" disabled={Boolean(operation)}>
                        {operation === "generate" ? "Generating…" : "Generate tokens"}
                    </button>
                </form>
            </div>

            <div className="teacher-token-panel qr-delivery-panel">
                <div className="teacher-token-header">
                    <div><h2>QR downloads</h2><p>Download labeled PNG passes individually or together in one ZIP.</p></div>
                </div>
                <label htmlFor="teacher-voting-site">Voting-site address</label>
                <input id="teacher-voting-site" type="url" value={site} disabled={Boolean(operation)}
                    onChange={event => setSite(event.target.value)} aria-invalid={Boolean(siteError)}
                    aria-describedby="teacher-site-help" placeholder="https://your-voting-site.example" />
                <p id="teacher-site-help" className={siteError || localOnly ? "qr-address-note" : "qr-site-help"}>
                    {siteError || (localOnly
                        ? "This address opens on this computer. Enter your Wi-Fi or public site address for phones."
                        : "Use an address that teachers can reach from their phones.")}
                </p>

                <div className="qr-delivery-layout">
                    <aside className="teacher-qr-preview" aria-label="QR preview">
                        {previewToken ? (
                            <>
                                <h3>Pass #{previewToken.id}</h3>
                                {preview ? <img src={preview} alt={`QR preview for teacher pass ${previewToken.id}`} /> :
                                    <div className="qr-preview-placeholder">{siteError || previewError || "Preparing QR…"}</div>}
                                <p>Expires {new Date(previewToken.expiresAt).toLocaleString()}</p>
                                <button type="button" className="secondary-button" disabled={Boolean(operation) || !origin || !usableToken(previewToken, now)}
                                    onClick={() => download([previewToken])}>Download PNG</button>
                            </>
                        ) : <p>Generate tokens to preview a QR pass.</p>}
                    </aside>
                    <div className="teacher-pass-list">
                        <div className="token-selection-toolbar">
                            <label className="token-select-all">
                                <input type="checkbox" checked={allSelected} disabled={Boolean(operation) || !activeTokens.length}
                                    ref={input => { if (input) input.indeterminate = selected.length > 0 && !allSelected; }}
                                    onChange={event => setSelectedIds(event.target.checked ? activeTokens.map(token => token.id) : [])} />
                                Select all active
                            </label>
                            <button type="button" className="primary-button" disabled={Boolean(operation) || !selected.length || !origin}
                                onClick={() => download(selected, true)}>
                                {operation === "download" ? `Preparing QR files… ${progress}` : `Download ZIP (${selected.length})`}
                            </button>
                        </div>
                        {tokens.length === 0 ? <p className="token-list-empty">Your generated passes will appear here.</p> : (
                            <ul className="teacher-pass-rows">
                                {tokens.map(token => {
                                    const available = usableToken(token, now);
                                    const status = !token.active ? "Inactive" : available ? (token.used ? "In use" : "Active") : "Expired";
                                    return (
                                        <li className="teacher-pass-row" key={token.id} data-preview={previewToken?.id === token.id}>
                                            <input type="checkbox" aria-label={`Select pass ${token.id}`} disabled={Boolean(operation) || !available}
                                                checked={available && selectedIds.includes(token.id)}
                                                onChange={event => setSelectedIds(current => event.target.checked ? [...current, token.id] : current.filter(id => id !== token.id))} />
                                            <div className="teacher-pass-details">
                                                <button type="button" className="token-preview-button" disabled={Boolean(operation)} onClick={() => setPreviewId(token.id)}
                                                    aria-label={`Preview pass ${token.id}`} aria-pressed={previewToken?.id === token.id}>Pass #{token.id}</button>
                                                <small>Expires {new Date(token.expiresAt).toLocaleString()}</small>
                                            </div>
                                            <span className="token-badge" data-status={status}>{status}</span>
                                            <div className="teacher-pass-actions">
                                                <button type="button" className="secondary-button" disabled={Boolean(operation) || !available || !origin}
                                                    aria-label={`Download PNG for pass ${token.id}`} onClick={() => download([token])}>PNG</button>
                                                <button type="button" className="delete-button" disabled={Boolean(operation)}
                                                    aria-label={`Delete pass ${token.id}`} onClick={() => deleteToken(token)}>
                                                    {operation === `delete-${token.id}` ? "Deleting…" : "Delete"}
                                                </button>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </div>
            </div>
            {error && <div className="teacher-access-message error" role="alert">{error}</div>}
            {message && <div className="teacher-access-message success" role="status">{message}</div>}
        </section>
    );
}

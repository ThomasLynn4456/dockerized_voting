import QRCode from "qrcode";

export function votingSiteOrigin(value) {
    let url;
    try {
        url = new URL(value.trim());
    } catch {
        throw new Error("Enter a full voting-site address starting with http:// or https://.");
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("Use an HTTP or HTTPS voting-site address without login details.");
    }
    return url.origin;
}

export function teacherVotingUrl(origin, token) {
    const url = new URL("/teacher-vote", origin);
    url.searchParams.set("token", token);
    return url.href;
}

export function teacherQrFilename(token) {
    return `teacher-pass-${token.id}.png`;
}

export async function createTeacherQrImage(token, origin) {
    const qr = document.createElement("canvas");
    await QRCode.toCanvas(qr, teacherVotingUrl(origin, token.token), {
        width: 704, margin: 4, errorCorrectionLevel: "M",
        color: { dark: "#10251f", light: "#ffffff" },
    });

    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1080;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.textAlign = "center";
    context.fillStyle = "#174f41";
    context.font = "700 32px system-ui, sans-serif";
    context.fillText("UniVote · Teacher voting", 450, 60);
    context.fillStyle = "#233b34";
    context.font = "600 24px system-ui, sans-serif";
    context.fillText(`Pass #${token.id}`, 450, 112);
    context.drawImage(qr, 98, 150);
    context.font = "600 26px system-ui, sans-serif";
    context.fillText("Scan to open your ballot", 450, 916);
    context.font = "20px system-ui, sans-serif";
    context.fillText(`Expires ${new Date(token.expiresAt).toLocaleString()}`, 450, 966);
    context.fillStyle = "#5b7068";
    context.fillText(new URL(origin).host, 450, 1014, 790);

    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
            if (blob) resolve(blob);
            else reject(new Error("Could not create the QR image. Please try again."));
        }, "image/png");
    });
}

export async function createTeacherQrZip(tokens, origin, onProgress) {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    for (const [index, token] of tokens.entries()) {
        const image = await createTeacherQrImage(token, origin);
        zip.file(teacherQrFilename(token), await image.arrayBuffer());
        onProgress(index + 1);
    }
    return zip.generateAsync({ type: "blob" });
}

export function downloadQrFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

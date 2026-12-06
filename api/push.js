import { githubBackupUrl, githubHeaders, isBackupId, mergeBackupAppearance } from "../lib/backup.js";
import { hasSession, isSameOriginPost, setPrivate } from "../lib/session.js";

export default async function handler(req, res) {
    setPrivate(res);
    if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido." });
    if (!isSameOriginPost(req)) return res.status(403).json({ error: "Origen no autorizado." });
    if (!hasSession(req)) return res.status(401).json({ error: "Inicia sesión para continuar." });

    const { videoId, data } = req.body || {};
    if (!isBackupId(videoId) || !data || typeof data !== "object" || Array.isArray(data)) {
        return res.status(400).json({ error: "Registro de respaldo inválido." });
    }

    const url = githubBackupUrl(videoId);
    try {
        const current = await fetch(url, { headers: githubHeaders(), signal: AbortSignal.timeout(8000) });
        if (!current.ok && current.status !== 404) {
            return res.status(502).json({ error: "No se pudo consultar el respaldo en GitHub." });
        }
        const currentFile = current.ok ? await current.json() : null;
        const backup = videoId === "_taxonomy" ? await mergeBackupAppearance(data, currentFile, url) : data;
        const result = await fetch(url, {
            method: "PUT",
            headers: { ...githubHeaders(), "Content-Type": "application/json" },
            body: JSON.stringify({
                message: "Sync Cloud: " + videoId,
                content: Buffer.from(JSON.stringify(backup, null, 2)).toString("base64"),
                sha: currentFile?.sha
            }),
            signal: AbortSignal.timeout(12000)
        });
        if (!result.ok) {
            return res.status(result.status === 409 ? 409 : 502).json({ error: "No se pudo guardar el respaldo en GitHub." });
        }
        return res.status(200).json({
            success: true,
            ...(videoId === "_taxonomy" && backup.appearance ? { appearance: backup.appearance } : {})
        });
    } catch {
        return res.status(502).json({ error: "Error de conexión con GitHub." });
    }
}

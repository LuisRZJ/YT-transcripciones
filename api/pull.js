import { githubBackupUrl, githubHeaders, isBackupId } from "../lib/backup.js";
import { hasSession, setPrivate } from "../lib/session.js";

export default async function handler(req, res) {
    setPrivate(res);
    if (req.method !== "GET") return res.status(405).json({ error: "Método no permitido." });
    if (!hasSession(req)) return res.status(401).json({ error: "Inicia sesión para continuar." });

    const id = req.query?.id;
    if (id !== undefined && !isBackupId(id)) {
        return res.status(400).json({ error: "Registro de respaldo inválido." });
    }
    try {
        const response = await fetch(githubBackupUrl(id), {
            headers: githubHeaders(Boolean(id)),
            signal: AbortSignal.timeout(10000)
        });
        if (response.status === 404 && !id) return res.status(200).json({ success: true, fileIds: [] });
        if (!response.ok) {
            return res.status(response.status === 404 ? 404 : 502).json({ error: "No se pudo leer el respaldo en GitHub." });
        }
        const data = await response.json();
        if (id) return res.status(200).json({ success: true, data });
        const fileIds = data.filter((entry) => entry.type === "file" && entry.name.endsWith(".json"))
            .map((entry) => entry.name.slice(0, -5))
            .filter(isBackupId);
        return res.status(200).json({ success: true, fileIds });
    } catch {
        return res.status(502).json({ error: "Error de conexión con GitHub." });
    }
}

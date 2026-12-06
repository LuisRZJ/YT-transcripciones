import { formatChunkWithAI, generateMetaWithAI } from "../lib/ai-processing.js";
import { fetchSupadataTranscript } from "../lib/providers.js";
import { hasSession, isSameOriginPost, setPrivate, withinRateLimit } from "../lib/session.js";

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
    setPrivate(res);
    if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido." });
    if (!isSameOriginPost(req)) return res.status(403).json({ error: "Origen no autorizado." });
    if (!hasSession(req)) return res.status(401).json({ error: "Inicia sesión para continuar." });

    const { action, videoId, text, model, provider } = req.body || {};
    const transcription = action === "transcript";
    if (transcription && (typeof videoId !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(videoId))) {
        return res.status(400).json({ error: "ID de YouTube inválido." });
    }
    if (!transcription && (!["format", "metadata"].includes(action) ||
        typeof text !== "string" || !text.trim() || text.length > 24000 ||
        (model != null && (typeof model !== "string" || !/^[A-Za-z0-9_.:/-]{1,140}$/.test(model))) ||
        (provider != null && !["openrouter", "google"].includes(provider)))) {
        return res.status(400).json({ error: "Solicitud de procesamiento inválida." });
    }
    if (!withinRateLimit(req, transcription ? "transcript" : "ai", transcription ? 15 : 40)) {
        return res.status(429).json({ error: "Demasiadas solicitudes. Intenta de nuevo en un minuto." });
    }

    try {
        if (transcription) {
            return res.status(200).json({ result: await fetchSupadataTranscript(videoId) });
        }
        let usage;
        const options = { model, preference: provider, onUsage: (value) => { usage = value; } };
        const result = action === "format" ? await formatChunkWithAI(text, options) :
            await generateMetaWithAI(text, options);
        return res.status(200).json({ result, usage });
    } catch (error) {
        const status = error.status || 502;
        // Keep provider authentication failures distinct from an expired app session.
        const publicStatus = [401, 403].includes(status) ? 502 : status;
        const message = status !== publicStatus ? "El proveedor rechazó la credencial configurada en Vercel." :
            error.status ? error.message : "No se pudo procesar la respuesta del proveedor.";
        return res.status(publicStatus).json({ error: message });
    }
}

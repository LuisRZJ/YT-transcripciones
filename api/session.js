import { hasSession, isSameOriginPost, matchesLoginSecret, sessionCookie, setPrivate, withinRateLimit } from "../lib/session.js";

export default function handler(req, res) {
    setPrivate(res);
    if (req.method === "GET") {
        const authenticated = hasSession(req);
        return res.status(authenticated ? 200 : 401).json({ authenticated });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido." });
    if (!isSameOriginPost(req)) return res.status(403).json({ error: "Origen no autorizado." });
    if (req.body?.action === "logout") {
        res.setHeader("Set-Cookie", sessionCookie(false));
        return res.status(200).json({ authenticated: false });
    }
    if (!withinRateLimit(req, "login", 8)) {
        return res.status(429).json({ error: "Demasiados intentos. Espera un minuto." });
    }
    if (!process.env.API_SYNC_SECRET) {
        return res.status(503).json({ error: "El acceso todavía no está configurado en Vercel." });
    }
    if (!matchesLoginSecret(req.body?.secret)) {
        return res.status(401).json({ error: "Contraseña incorrecta." });
    }
    res.setHeader("Set-Cookie", sessionCookie(true));
    return res.status(200).json({ authenticated: true });
}

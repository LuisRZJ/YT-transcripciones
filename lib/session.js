import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const COOKIE = "__Host-yt_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const windows = new Map();

function digest(value) {
    return createHash("sha256").update(value).digest();
}

export function matchesLoginSecret(value) {
    const secret = process.env.API_SYNC_SECRET;
    return Boolean(secret && typeof value === "string" && value.length <= 1024 &&
        timingSafeEqual(digest(value), digest(secret)));
}

function signature(payload, secret) {
    return createHmac("sha256", secret).update("yt-session-v1:").update(payload).digest("base64url");
}

export function hasSession(req) {
    const secret = process.env.API_SYNC_SECRET;
    const cookie = (req.headers.cookie || "").split(/;\s*/).find((part) => part.startsWith(COOKIE + "="));
    const token = cookie?.slice(COOKIE.length + 1);
    if (!secret || !token || !/^\d{10,13}\.[A-Za-z0-9_-]{43}$/.test(token)) return false;
    const [expires, signed] = token.split(".");
    return Number(expires) > Date.now() && timingSafeEqual(digest(signed), digest(signature(expires, secret)));
}

export function sessionCookie(active) {
    const expires = String(Date.now() + SESSION_SECONDS * 1000);
    const value = active ? expires + "." + signature(expires, process.env.API_SYNC_SECRET) : "";
    return COOKIE + "=" + value + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" +
        (active ? SESSION_SECONDS : 0);
}

export function setPrivate(res) {
    res.setHeader("Cache-Control", "private, no-store");
}

export function isSameOriginPost(req) {
    const origin = req.headers.origin;
    if (!origin || req.headers["sec-fetch-site"] === "cross-site") return false;
    try {
        const expected = new URL(origin);
        return expected.origin === origin && expected.host === req.headers.host;
    } catch {
        return false;
    }
}

// This counter is local to one function instance. Provider quotas still apply globally.
export function withinRateLimit(req, category, limit) {
    const ip = req.headers["x-vercel-forwarded-for"] || req.socket?.remoteAddress || "local";
    const currentWindow = Math.floor(Date.now() / 60000);
    const key = category + ":" + ip;
    for (const [entry, value] of windows) {
        if (value.window !== currentWindow) windows.delete(entry);
    }
    const counter = windows.get(key) || { window: currentWindow, count: 0 };
    if (counter.count >= limit || (!windows.has(key) && windows.size >= 2000)) return false;
    counter.count++;
    windows.set(key, counter);
    return true;
}

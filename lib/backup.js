import { latestAppearance } from "../js/funciones/appearance.js";

export async function mergeBackupAppearance(data, current, url) {
    let previous;
    if (current?.encoding === "base64" && typeof current.content === "string") {
        previous = JSON.parse(Buffer.from(current.content, "base64").toString("utf8"));
    } else if (current?.sha) {
        const response = await fetch(url, { headers: githubHeaders(true), signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error("No se pudo leer la organización actual.");
        previous = await response.json();
    }
    const { appearance: incoming, ...organization } = data;
    const appearance = latestAppearance(previous?.appearance, incoming);
    return appearance ? { ...organization, appearance } : organization;
}

export function isBackupId(id) {
    return typeof id === "string" && (id === "_taxonomy" || /^[A-Za-z0-9_-]{11}$/.test(id));
}

export function githubBackupUrl(id) {
    const { GITHUB_OWNER, GITHUB_REPO } = process.env;
    const path = id ? "transcripts/" + encodeURIComponent(id) + ".json" : "transcripts";
    return "https://api.github.com/repos/" + encodeURIComponent(GITHUB_OWNER) + "/" +
        encodeURIComponent(GITHUB_REPO) + "/contents/" + path;
}

export function githubHeaders(raw = false) {
    return {
        Authorization: "Bearer " + process.env.GITHUB_TOKEN,
        Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        "User-Agent": "YT-Transcripts-Cloud-Sync"
    };
}

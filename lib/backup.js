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

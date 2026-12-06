export async function appFetch(url, options) {
    const response = await fetch(url, { ...options, cache: "no-store" });
    if (response.status === 401) window.dispatchEvent(new Event("session-expired"));
    return response;
}

export async function processOnServer(payload) {
    const response = await appFetch("/api/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw Object.assign(new Error(body.error || "Error al comunicarse con el servidor."), { status: response.status });
    }
    return body;
}

export async function fetchSupadataTranscript(videoId) {
    const { result } = await processOnServer({ action: "transcript", videoId });
    return result;
}

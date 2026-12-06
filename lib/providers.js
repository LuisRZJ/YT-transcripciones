const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const GOOGLE_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

export function providerError(status, message) {
    return Object.assign(new Error(message), { status });
}

async function requestProvider(url, options, service, timeout = 45000) {
    let response;
    try {
        response = await fetch(url, { ...options, signal: AbortSignal.timeout(timeout) });
    } catch (error) {
        if (error.name === "TimeoutError") throw providerError(504, service + ": se agotó el tiempo de espera.");
        throw providerError(502, service + ": error de conexión.");
    }
    if (!response.ok) {
        const status = [400, 401, 402, 403, 404, 429].includes(response.status) ? response.status : 502;
        throw providerError(status, service + ": el proveedor respondió con HTTP " + response.status + ".");
    }
    return response.json().catch(() => { throw providerError(502, service + ": respuesta inválida."); });
}

export function fetchSupadataTranscript(videoId) {
    const apiKey = process.env.SUPADATA_API_KEY?.trim();
    if (!apiKey) throw providerError(503, "Supadata todavía no está configurado en Vercel.");
    const url = new URL("https://api.supadata.ai/v1/youtube/transcript");
    url.searchParams.set("url", "https://www.youtube.com/watch?v=" + videoId);
    return requestProvider(url, { headers: { "x-api-key": apiKey, Accept: "application/json" } }, "Supadata");
}

export async function callOpenRouter(payload) {
    const start = performance.now();
    const result = await requestProvider(OPENROUTER_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + process.env.OPENROUTER_API_KEY.trim(),
            "X-Title": "Extractor YT"
        },
        body: JSON.stringify(payload)
    }, "OpenRouter", 25000);
    if (result.error || !Array.isArray(result.choices) || !result.choices.length) {
        throw providerError(502, "OpenRouter: respuesta sin contenido.");
    }
    result._elapsedMs = Math.max(1, performance.now() - start);
    return result;
}

export async function callGoogleAiStudio(prompt, modelId) {
    const start = performance.now();
    const result = await requestProvider(GOOGLE_BASE_URL + "/" + modelId + ":generateContent", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GOOGLE_AI_STUDIO_API_KEY.trim()
        },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    }, "Google AI Studio", 25000);
    const parts = result?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts)
        ? parts.filter((part) => !part?.thought && typeof part?.text === "string")
            .map((part) => part.text).join("").trim()
        : "";
    if (!text) {
        throw providerError(502, "Google AI Studio: respuesta sin contenido.");
    }
    return { text, rawResult: result, elapsedMs: Math.max(1, performance.now() - start) };
}

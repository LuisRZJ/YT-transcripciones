import { processOnServer } from "./api-client.js";
import { DEFAULT_AI_PROVIDER, STORAGE_KEYS } from "./state.js";

export function chunkText(text, maxChars = 4000) {
    const chunks = [];
    let remaining = text.trim();
    while (remaining.length > maxChars) {
        const boundary = remaining.slice(0, maxChars + 1).search(/\s\S*$/);
        const end = boundary > 0 ? boundary : maxChars;
        chunks.push(remaining.slice(0, end));
        remaining = remaining.slice(end).trimStart();
    }
    if (remaining) chunks.push(remaining);
    return chunks;
}

async function requestAI(action, text, onUsage) {
    const model = localStorage.getItem(STORAGE_KEYS.openrouterModelId)?.trim() || undefined;
    const storedProvider = localStorage.getItem(STORAGE_KEYS.aiProviderPreference);
    const provider = storedProvider === "google" ? "google" : DEFAULT_AI_PROVIDER;
    const { result, usage } = await processOnServer({ action, text, model, provider });
    if (usage && typeof onUsage === "function") onUsage(usage);
    return result;
}

export function formatChunkWithAI(chunk, onUsage) {
    return requestAI("format", chunk, onUsage);
}

export function generateMetaWithAI(text, onUsage) {
    return requestAI("metadata", text.slice(0, 8000), onUsage);
}

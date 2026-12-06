import { refs, rerenderIcons } from "./dom.js";
import { clearFieldFeedback } from "./feedback.js";
import { showToast } from "./ui-actions.js";
import { scheduleHeaderOffsetSync } from "../app.js";

export function clearLegacyCredentials() {
    for (const key of ["supadata_api_key", "openrouter_api_key", "google_ai_studio_api_key",
        "vercel_sync_secret", "session_expiry", "google_ai_daily_usage"]) {
        localStorage.removeItem(key);
    }
}

export async function isSessionValid() {
    try {
        return (await fetch("/api/session", { cache: "no-store" })).ok;
    } catch {
        return false;
    }
}

async function changeSession(data) {
    const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        cache: "no-store"
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "No se pudo verificar la sesión.");
}

export async function loginWithSecret(secret) {
    await changeSession({ secret });
    if (refs.loginSecretInput) refs.loginSecretInput.value = "";
    showMainApp();
}

export async function logout() {
    try {
        await changeSession({ action: "logout" });
        showLoginView();
        showToast("Sesión cerrada correctamente.");
    } catch {
        showToast("No se pudo cerrar sesión. Inténtalo de nuevo.");
    }
}

/**
 * Muestra la vista principal de la app y oculta la vista de login.
 */
export function showMainApp() {
    if (refs.loginView) {
        refs.loginView.classList.add("hidden");
    }

    if (refs.appHeader) {
        refs.appHeader.classList.remove("hidden");
    }

    if (refs.appContent) {
        refs.appContent.classList.remove("hidden");
    }

    rerenderIcons();
    scheduleHeaderOffsetSync();
}

/**
 * Muestra la pantalla de inicio de sesión y oculta la app principal.
 */
export function showLoginView() {
    if (refs.appHeader) {
        refs.appHeader.classList.add("hidden");
    }

    if (refs.appContent) {
        refs.appContent.classList.add("hidden");
    }

    if (refs.loginView) {
        refs.loginView.classList.remove("hidden");
    }

    // Resetear formulario de login si existe
    if (refs.loginSecretInput) {
        refs.loginSecretInput.value = "";
        clearFieldFeedback(refs.loginSecretInput);
    }

    if (refs.loginErrorMsg) {
        refs.loginErrorMsg.classList.add("hidden");
    }

    rerenderIcons();
}

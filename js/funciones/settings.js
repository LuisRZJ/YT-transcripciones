import { refs, rerenderIcons } from "./dom.js";
import { GOOGLE_AI_STUDIO_MODEL, STORAGE_KEYS } from "./state.js";
import { showToast } from "./ui-actions.js";
import { getAppearance, saveThemePreference } from "./appearance.js";

export function openSettingsModal() {
    if (!refs.settingsModal) {
        return;
    }

    if (refs.modalModelId) {
        refs.modalModelId.value = localStorage.getItem(STORAGE_KEYS.openrouterModelId) || "";
    }

    if (refs.modalThemePreference) {
        refs.modalThemePreference.value = getAppearance().mode;
    }

    if (refs.modalAiProviderSelect) {
        refs.modalAiProviderSelect.value = localStorage.getItem(STORAGE_KEYS.aiProviderPreference) || "openrouter";
    }

    if (refs.modalGoogleAiModel) {
        refs.modalGoogleAiModel.textContent = GOOGLE_AI_STUDIO_MODEL;
    }

    refs.settingsModal.classList.remove("hidden");
    setTimeout(() => {
        refs.settingsModal.classList.remove("opacity-0");
    }, 10);
    rerenderIcons();
}

export function closeSettingsModal() {
    if (!refs.settingsModal) {
        return;
    }

    refs.settingsModal.classList.add("opacity-0");
    setTimeout(() => {
        refs.settingsModal.classList.add("hidden");
    }, 200);
}

export function saveSettings() {
    const model = refs.modalModelId?.value.trim() || "";
    if (model && !/^[A-Za-z0-9_.:/-]{1,140}$/.test(model)) {
        showToast("El identificador del modelo no es válido.");
        return;
    }
    if (model) localStorage.setItem(STORAGE_KEYS.openrouterModelId, model);
    else localStorage.removeItem(STORAGE_KEYS.openrouterModelId);
    localStorage.setItem(STORAGE_KEYS.aiProviderPreference, refs.modalAiProviderSelect?.value || "openrouter");
    saveThemePreference(refs.modalThemePreference?.value);
    closeSettingsModal();
    showToast("Ajustes guardados correctamente.");
}

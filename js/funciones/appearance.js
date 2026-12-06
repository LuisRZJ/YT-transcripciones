const STORAGE_KEY = "yt_appearance";
const DEFAULT_APPEARANCE = { mode: "system", updatedAt: 0 };
const MODES = ["light", "dark", "system"];

let systemTheme;

export function normalizeAppearance(value) {
    if (!MODES.includes(value?.mode) || !Number.isSafeInteger(value.updatedAt) || value.updatedAt < 0) {
        return null;
    }
    return { mode: value.mode, updatedAt: value.updatedAt };
}

export function latestAppearance(first, second) {
    const a = normalizeAppearance(first);
    const b = normalizeAppearance(second);
    if (!a || !b) return a || b;
    if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
    return a.mode >= b.mode ? a : b;
}

export function getAppearance() {
    try {
        return normalizeAppearance(JSON.parse(localStorage.getItem(STORAGE_KEY))) || DEFAULT_APPEARANCE;
    } catch {
        return DEFAULT_APPEARANCE;
    }
}

function applyAppearance({ mode }) {
    const prefersDark = systemTheme?.matches ?? window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
    const dark = mode === "dark" || (mode === "system" && prefersDark);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0f172a" : "#dc2626");
}

function storeAppearance(appearance) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    applyAppearance(appearance);
}

export function saveThemePreference(mode) {
    if (!MODES.includes(mode)) return;
    const current = getAppearance();
    if (mode === current.mode) return;
    storeAppearance({ mode, updatedAt: Math.max(Date.now(), current.updatedAt + 1) });
}

export function restoreAppearance(value, { onlyNewer = false } = {}) {
    const incoming = normalizeAppearance(value);
    if (!incoming) return false;

    const current = getAppearance();
    const chosen = onlyNewer ? latestAppearance(incoming, current) : incoming;
    if (chosen.mode !== current.mode || chosen.updatedAt !== current.updatedAt) {
        storeAppearance(chosen);
    }
    return chosen.mode === incoming.mode && chosen.updatedAt === incoming.updatedAt;
}

export function initAppearance() {
    systemTheme = window.matchMedia?.("(prefers-color-scheme: dark)");
    const updateSystemTheme = () => {
        const appearance = getAppearance();
        if (appearance.mode === "system") applyAppearance(appearance);
    };
    if (systemTheme?.addEventListener) {
        systemTheme.addEventListener("change", updateSystemTheme);
    } else {
        systemTheme?.addListener?.(updateSystemTheme);
    }
    window.addEventListener("storage", (event) => {
        if (event.key === STORAGE_KEY || event.key === null) applyAppearance(getAppearance());
    });
    applyAppearance(getAppearance());
}

export const STORAGE_KEYS = {
    openrouterModelId: "openrouter_model_id",
    aiProviderPreference: "ai_provider_preference",
    history: "saved_transcripts_history",
    folders: "saved_transcripts_folders",
    categories: "saved_transcripts_categories",
    appVersion: "app_version",
    appLastVersionCheckAt: "app_last_version_check_at"
};

export const DEFAULT_OPENROUTER_MODEL_ID = "deepseek/deepseek-v4-flash";
export const DEFAULT_AI_PROVIDER = "openrouter"; // "openrouter" | "google"
export const GOOGLE_AI_STUDIO_MODEL = "gemini-3.5-flash-lite";

// Tarifa estimada para gemini-3.5-flash-lite en tier de pago (USD por 1M de tokens)
export const GOOGLE_AI_STUDIO_PRICING = {
    inputPerM: 0.30,
    outputPerM: 2.50
};


export const state = {
    currentTab: "text",
    currentData: null,
    currentMetadata: {
        videoId: null,
        title: null,
        authorName: null,
        authorUrl: null,
        thumbnailUrl: null
    },
    finalAiData: {
        title: "",
        summary: "",
        formattedText: ""
    },
    aiUsage: null,
    forceNextFetch: false,
    syncStatus: {
        isSyncing: false,
        isChecking: false,
        pendingPushCount: 0,
        pendingPullCount: 0,
        currentStep: "",
        lastCheckedAt: null
    },
    cloudRestore: {
        isVisible: false,
        missingCount: 0,
        totalCount: 0
    },
    appUpdate: {
        isChecking: false,
        lastKnownVersion: null,
        hasPendingReload: false
    }
};

import { byId, refs, rerenderIcons } from "./dom.js";
import { state } from "./state.js";
import { appFetch } from "./api-client.js";
import { showToast } from "./ui-actions.js";
import { getHistory, openHistoryModal, renderHistoryList, saveHistory } from "./history.js";
import { getFolders, saveFolders, getCategories, saveCategories } from "./taxonomy.js";
import { renderDashboard } from "./dashboard.js";

let pendingCloudUpdates = [];

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function updateActionButtonState({ button, textNode, iconId, idleIcon, message, isSpinning }) {
    if (!button || !textNode) {
        return;
    }

    textNode.textContent = message;
    button.disabled = isSpinning;

    const icon = byId(iconId);
    if (icon) {
        icon.classList.remove("animate-spin");
        icon.setAttribute("data-lucide", isSpinning ? "loader-2" : idleIcon);
        if (isSpinning) {
            icon.classList.add("animate-spin");
        }
    }

    rerenderIcons();

    const renderedIcon = byId(iconId);
    if (renderedIcon) {
        renderedIcon.classList.remove("animate-spin");
        if (isSpinning) {
            renderedIcon.classList.add("animate-spin");
        }
    }
}

function setImportUiState(message, isSpinning = true) {
    updateActionButtonState({
        button: refs.btnImportCloud,
        textNode: refs.txtImport,
        iconId: "iconImport",
        idleIcon: "cloud-download",
        message,
        isSpinning
    });
}

function setBackupUiState(message, isSpinning = true) {
    updateActionButtonState({
        button: refs.btnBackupCloud,
        textNode: refs.txtBackup,
        iconId: "iconBackup",
        idleIcon: "cloud-upload",
        message,
        isSpinning
    });
}

function setCloudRestoreModalVisibility(isVisible) {
    if (!refs.cloudRestoreModal) {
        return;
    }

    state.cloudRestore.isVisible = isVisible;

    if (isVisible) {
        refs.cloudRestoreModal.classList.remove("hidden");
        refs.cloudRestoreModal.classList.add("flex");
        document.body.style.overflow = "hidden";
    } else {
        refs.cloudRestoreModal.classList.remove("flex");
        refs.cloudRestoreModal.classList.add("hidden");
        document.body.style.overflow = "";
    }

    rerenderIcons();
}

async function getCloudRestoreData() {
    const listRes = await appFetch("/api/pull");

    if (!listRes.ok) {
        return null;
    }

    const listData = await listRes.json();
    const cloudIds = (listData.fileIds || []).filter((id) => id !== "_api_keys" && id !== "_taxonomy");

    if (cloudIds.length === 0) {
        return null;
    }

    const localVideoIds = getHistory().map((item) => item.videoId);
    const missingLocally = cloudIds.filter((id) => !localVideoIds.includes(id));

    return {
        totalCount: cloudIds.length,
        missingCount: missingLocally.length,
        missingIds: missingLocally
    };
}

function showCloudRestoreModal(missingCount, totalCount) {
    if (!refs.cloudRestoreModalMsg) {
        return;
    }

    state.cloudRestore.missingCount = missingCount;
    state.cloudRestore.totalCount = totalCount;

    refs.cloudRestoreModalMsg.textContent = `Se encontraron ${totalCount} transcripción(es) en tu respaldo, de las cuales ${missingCount} no están en este navegador.`;
    setCloudRestoreModalVisibility(true);
}

function hideCloudRestoreModal() {
    setCloudRestoreModalVisibility(false);
}

export function isCloudRestoreModalOpen() {
    return state.cloudRestore.isVisible;
}

export async function checkCloudSyncStatus() {
    const localHistory = getHistory();
    const pendingPush = localHistory.filter((item) => item.synced !== true && item.videoId !== "unknown").length;
    state.syncStatus.pendingPushCount = pendingPush;

    state.syncStatus.isChecking = true;
    renderDashboard();

    try {
        const restoreData = await getCloudRestoreData();
        if (restoreData) {
            state.syncStatus.pendingPullCount = restoreData.missingCount || 0;
            state.cloudRestore.totalCount = restoreData.totalCount;
            state.syncStatus.lastCheckedAt = Date.now();
        } else {
            state.syncStatus.pendingPullCount = 0;
        }
    } catch (e) {
        // Fallo silencioso
    } finally {
        state.syncStatus.isChecking = false;
        renderDashboard();
    }
}

export async function checkCloudOnPageLoad() {
    await checkCloudSyncStatus();
    if (state.syncStatus.pendingPullCount > 0 && !isCloudRestoreModalOpen()) {
        showCloudRestoreModal(state.syncStatus.pendingPullCount, state.cloudRestore.totalCount);
    }
}

export function continueWithLocalData({ silent = false } = {}) {
    hideCloudRestoreModal();
    if (!silent) showToast("Continuando con datos locales. Puedes restaurar desde Historial cuando quieras.");
}

export async function restoreFromCloud() {
    hideCloudRestoreModal();
    openHistoryModal();
    await importFromCloud();
}

export async function importFromCloud() {
    setImportUiState("Verificando...");
    let localHistory = getHistory();

    try {
        const listRes = await appFetch("/api/pull");

        if (!listRes.ok) {
            throw new Error("Error listando archivos en la nube");
        }

        const listData = await listRes.json();
        const cloudIdsRaw = (listData.fileIds || []).filter((id) => id !== "_api_keys");

        let taxonomyImported = false;
        if (cloudIdsRaw.includes("_taxonomy")) {
            try {
                const taxRes = await appFetch("/api/pull?id=_taxonomy");
                if (taxRes.ok) {
                    const taxJson = await taxRes.json();
                    const taxData = taxJson.data || {};

                    if (Array.isArray(taxData.folders)) {
                        const localFolders = getFolders();
                        const mergedFolders = [...localFolders];
                        for (const rf of taxData.folders) {
                            if (!mergedFolders.some((lf) => lf.id === rf.id)) {
                                mergedFolders.push(rf);
                            }
                        }
                        saveFolders(mergedFolders);
                    }

                    if (Array.isArray(taxData.categories)) {
                        const localCategories = getCategories();
                        const mergedCategories = [...localCategories];
                        for (const rc of taxData.categories) {
                            if (!mergedCategories.some((lc) => lc.id === rc.id)) {
                                mergedCategories.push(rc);
                            }
                        }
                        saveCategories(mergedCategories);
                    }
                    taxonomyImported = true;
                }
            } catch (e) {
                console.error("Error importando taxonomía desde la nube", e);
            }
        }

        const cloudIds = cloudIdsRaw.filter((id) => id !== "_taxonomy");

        if (cloudIds.length === 0) {
            setImportUiState("Sin datos", false);
            if (taxonomyImported) {
                renderHistoryList();
                showToast("✓ Organización (carpetas/categorías) restaurada desde la nube.");
            } else {
                showToast("La nube está vacía. No hay datos que importar.");
            }
            setTimeout(() => setImportUiState("Importar desde Nube", false), 3000);
            return;
        }

        const localMap = Object.fromEntries(localHistory.map((item) => [item.videoId, item]));
        const missingLocally = cloudIds.filter((id) => !localMap[id]);
        const overlap = cloudIds.filter((id) => localMap[id]);
        let importedCount = 0;
        const newerInCloud = [];

        if (missingLocally.length > 0) {
            setImportUiState(`Importando ${missingLocally.length}...`);
            for (const pullId of missingLocally) {
                try {
                    const pullRes = await appFetch(`/api/pull?id=${pullId}`);

                    const pullData = await pullRes.json();
                    if (pullData.data) {
                        pullData.data.synced = true;
                        localHistory.push(pullData.data);
                        importedCount++;
                    }
                } catch (e) {
                    console.error(`Error descargando ${pullId}`, e);
                }
            }

            localHistory.sort((a, b) => b.id - a.id);
            saveHistory(localHistory);
            renderHistoryList();
        } else if (taxonomyImported) {
            renderHistoryList();
        }

        if (overlap.length > 0) {
            setImportUiState("Comparando versiones...");
            for (const videoId of overlap) {
                try {
                    const res = await appFetch(`/api/pull?id=${videoId}`);

                    if (!res.ok) {
                        continue;
                    }

                    const pulled = await res.json();
                    const cloudItem = pulled.data;
                    if (cloudItem && cloudItem.id > localMap[videoId].id) {
                        newerInCloud.push({ videoId, cloudItem, localItem: localMap[videoId] });
                    }
                } catch (e) {
                    // Ignorar errores puntuales de item.
                }
            }
        }

        setImportUiState("Listo", false);

        if (importedCount === 0 && newerInCloud.length === 0) {
            if (taxonomyImported) {
                showToast("✓ Organización (carpetas/categorías) restaurada desde la nube.");
            } else {
                showToast("✓ Todo está al día. No hay datos nuevos en la nube.");
            }
        } else {
            let message = "";
            if (importedCount > 0) {
                message += `${importedCount} transcripción(es) nuevas importadas. `;
            }
            if (taxonomyImported) {
                message += "Organización restaurada. ";
            }
            if (message) {
                showToast(message.trim());
            }
            if (newerInCloud.length > 0) {
                showCloudUpdatesBanner(newerInCloud);
            }
        }

        setTimeout(() => setImportUiState("Importar desde Nube", false), 3000);
    } catch (err) {
        console.error("Error en importación:", err);
        setImportUiState("Error", false);
        showToast("Error al conectar con la nube.");
        setTimeout(() => setImportUiState("Importar desde Nube", false), 3000);
    }
}

export function showCloudUpdatesBanner(newerItems) {
    if (!refs.historyListContainer) {
        return;
    }

    const existing = byId("cloudUpdatesBanner");
    if (existing) {
        existing.remove();
    }

    const banner = document.createElement("div");
    banner.id = "cloudUpdatesBanner";
    banner.className = "bg-sky-50 border-2 border-sky-300 rounded-lg p-4 flex items-start gap-3 shrink-0";

    const itemsList = newerItems
        .map((item) => `<li class="truncate">${escapeHtml(item.cloudItem.title || item.videoId)}</li>`)
        .join("");

    banner.innerHTML = `
        <i data-lucide="cloud-download" class="w-5 h-5 text-sky-600 shrink-0 mt-0.5"></i>
        <div class="flex-1">
            <p class="text-sm font-bold text-sky-900">${newerItems.length} transcripción(es) con versión más reciente en la nube</p>
            <ul class="text-xs text-sky-800 mt-1.5 space-y-0.5 list-disc list-inside">
                ${itemsList}
            </ul>
            <div class="flex gap-2 mt-3 flex-wrap">
                <button type="button" data-action="cloud-updates-apply" class="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs rounded transition-colors flex items-center gap-1.5">
                    <i data-lucide="download" class="w-3.5 h-3.5"></i> Actualizar todos (${newerItems.length})
                </button>
                <button type="button" data-action="cloud-updates-dismiss" class="px-3 py-1.5 bg-white hover:bg-sky-50 text-sky-700 font-medium text-xs rounded transition-colors border border-sky-200">
                    Descartar
                </button>
            </div>
        </div>
    `;

    pendingCloudUpdates = newerItems;
    refs.historyListContainer.prepend(banner);
    rerenderIcons();
}

export function dismissCloudUpdatesBanner() {
    const existing = byId("cloudUpdatesBanner");
    if (existing) {
        existing.remove();
    }
    pendingCloudUpdates = [];
}

export function applyAllCloudUpdates() {
    if (pendingCloudUpdates.length === 0) {
        return;
    }

    const history = getHistory();
    for (const { videoId, cloudItem } of pendingCloudUpdates) {
        const idx = history.findIndex((item) => item.videoId === videoId);
        if (idx !== -1) {
            cloudItem.synced = true;
            history[idx] = cloudItem;
        }
    }

    const updatedCount = pendingCloudUpdates.length;
    saveHistory(history);
    pendingCloudUpdates = [];
    renderHistoryList();
    showToast(`${updatedCount} transcripción(es) actualizadas desde la nube.`);
}

export async function backupToCloud() {
    const localHistory = getHistory();
    const pendingPush = localHistory.filter((item) => item.synced !== true && item.videoId !== "unknown");

    let taxonomyBackedUp = false;
    try {
        const localFolders = getFolders();
        const localCategories = getCategories();
        const taxRes = await appFetch("/api/push", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                videoId: "_taxonomy",
                data: {
                    folders: localFolders,
                    categories: localCategories,
                    updatedAt: Date.now()
                }
            })
        });
        if (taxRes.ok) {
            taxonomyBackedUp = true;
        }
    } catch (e) {
        console.error("Error subiendo taxonomía a la nube", e);
    }

    if (pendingPush.length === 0) {
        if (taxonomyBackedUp) {
            showToast("✓ Organización respaldada. Las transcripciones ya están al día.");
        } else {
            showToast("✓ Todo está respaldado. No hay nada nuevo que subir.");
        }
        setBackupUiState("Respaldar", false);
        return;
    }

    setBackupUiState(`Subiendo 0/${pendingPush.length}...`);

    try {
        let count = 0;
        for (const item of pendingPush) {
            count++;
            setBackupUiState(`Subiendo ${count}/${pendingPush.length}...`);
            try {
                const pushRes = await appFetch("/api/push", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ videoId: item.videoId, data: item })
                });

                if (pushRes.ok) {
                    item.synced = true;
                }
            } catch (e) {
                console.error(`Error subiendo ${item.videoId}`, e);
            }
        }

        saveHistory(localHistory);
        renderHistoryList();
        setBackupUiState("¡Respaldado!", false);
        showToast(`${pendingPush.length} transcripción(es) respaldadas en la nube.`);
        setTimeout(() => setBackupUiState("Respaldar", false), 3000);
    } catch (err) {
        console.error("Error en backup:", err);
        setBackupUiState("Error", false);
        showToast("Ocurrió un error al respaldar.");
        setTimeout(() => setBackupUiState("Respaldar", false), 3000);
    }
}
/**
 * Sincronización bidireccional interactiva activada desde la tarjeta del Dashboard.
 * Realiza descarga (pull) de elementos remotos faltantes y subida (push) de pendientes locales,
 * reportando el avance en tiempo real en la tarjeta.
 */
export async function syncBidirectionalFromDashboard() {
    if (state.syncStatus.isSyncing) {
        return;
    }

    state.syncStatus.isSyncing = true;
    state.syncStatus.currentStep = "Comprobando nube...";
    renderDashboard();

    try {
        // 1. Fase de Descarga (PULL)
        const listRes = await appFetch("/api/pull");

        if (!listRes.ok) {
            throw new Error(`Error conectando con la nube (HTTP ${listRes.status})`);
        }

        const listData = await listRes.json();
        const cloudIdsRaw = (listData.fileIds || []).filter((id) => id !== "_api_keys");

        // 1.1 Descargar taxonomía si existe
        const taxIndex = cloudIdsRaw.indexOf("_taxonomy");
        if (taxIndex !== -1) {
            cloudIdsRaw.splice(taxIndex, 1);
            try {
                const taxRes = await appFetch("/api/pull?id=_taxonomy");
                if (taxRes.ok) {
                    const taxJson = await taxRes.json();
                    const taxData = taxJson.data || {};
                    if (Array.isArray(taxData.folders)) {
                        const localFolders = getFolders();
                        const mergedFolders = [...localFolders];
                        for (const rF of taxData.folders) {
                            if (!mergedFolders.some((lf) => lf.id === rF.id)) {
                                mergedFolders.push(rF);
                            }
                        }
                        saveFolders(mergedFolders);
                    }
                    if (Array.isArray(taxData.categories)) {
                        const localCats = getCategories();
                        const mergedCats = [...localCats];
                        for (const rC of taxData.categories) {
                            if (!mergedCats.some((lc) => lc.id === rC.id)) {
                                mergedCats.push(rC);
                            }
                        }
                        saveCategories(mergedCats);
                    }
                }
            } catch (e) {
                // Continuar si falla
            }
        }

        // 1.2 Descargar transcripciones remotas faltantes
        let localHistory = getHistory();
        const localVideoIds = new Set(localHistory.map((item) => item.videoId));
        const missingLocally = cloudIdsRaw.filter((id) => !localVideoIds.has(id));

        for (let i = 0; i < missingLocally.length; i++) {
            const pullId = missingLocally[i];
            state.syncStatus.currentStep = `Descargando ${i + 1}/${missingLocally.length}...`;
            renderDashboard();

            try {
                const pullRes = await appFetch(`/api/pull?id=${pullId}`);
                if (pullRes.ok) {
                    const pullData = await pullRes.json();
                    if (pullData.data) {
                        const importedItem = {
                            ...pullData.data,
                            synced: true,
                            id: pullData.data.id || `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
                        };
                        localHistory.push(importedItem);
                        saveHistory(localHistory);
                    }
                }
            } catch (err) {
                console.warn(`Error al descargar ${pullId}:`, err);
            }
        }

        state.syncStatus.currentStep = "Respaldando organización...";
        renderDashboard();
        try {
            const localFolders = getFolders();
            const localCategories = getCategories();
            await appFetch("/api/push", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    videoId: "_taxonomy",
                    data: {
                        folders: localFolders,
                        categories: localCategories
                    }
                })
            });
        } catch (e) {
            // Continuar
        }

        localHistory = getHistory();
        const pendingPush = localHistory.filter((item) => item.synced !== true && item.videoId !== "unknown");

        for (let j = 0; j < pendingPush.length; j++) {
            const item = pendingPush[j];
            state.syncStatus.currentStep = `Subiendo ${j + 1}/${pendingPush.length}...`;
            renderDashboard();

            try {
                const pushRes = await appFetch("/api/push", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ videoId: item.videoId, data: item })
                });

                if (pushRes.ok) {
                    item.synced = true;
                    saveHistory(localHistory);
                }
            } catch (err) {
                console.warn(`Error al subir ${item.videoId}:`, err);
            }
        }

        state.syncStatus.pendingPushCount = localHistory.filter((item) => item.synced !== true && item.videoId !== "unknown").length;
        state.syncStatus.pendingPullCount = 0;
        state.syncStatus.currentStep = "";
        state.syncStatus.lastCheckedAt = Date.now();
        showToast("¡Sincronización en la nube completada con éxito!");
    } catch (err) {
        showToast(`Error al sincronizar: ${err.message || "Error de red"}`);
    } finally {
        state.syncStatus.isSyncing = false;
        state.syncStatus.isChecking = false;
        state.syncStatus.currentStep = "";
        renderDashboard();
        renderHistoryList();
    }
}

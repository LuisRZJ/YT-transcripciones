import { byId, refs, rerenderIcons } from "./dom.js";

let finishConfirmation = null;

export function requestConfirmation({ title, message, confirmLabel, alternateLabel, trigger }) {
    const dialog = refs.confirmationDialog;
    if (typeof dialog?.showModal !== "function" || finishConfirmation || dialog.open) {
        return Promise.resolve("cancel");
    }

    const origin = trigger || document.activeElement;
    const alternate = byId("confirmationAlternate");
    byId("confirmationTitle").textContent = title;
    byId("confirmationMessage").textContent = message;
    byId("confirmationAccept").textContent = confirmLabel;
    alternate.textContent = alternateLabel || "";
    alternate.hidden = !alternateLabel;
    byId("confirmationActions").classList.toggle("confirmation-actions-stacked", Boolean(alternateLabel));
    dialog.returnValue = "cancel";

    return new Promise((resolve) => {
        const listeners = new AbortController();
        const { signal } = listeners;
        const finish = (choice) => {
            listeners.abort();
            finishConfirmation = null;
            if (dialog.open) dialog.close(choice);
            resolve(choice);
            queueMicrotask(() => {
                if (dialog.open) return;
                const target = origin?.getClientRects().length ? origin : refs.historySearchInput;
                if (target?.getClientRects().length) target.focus({ preventScroll: true });
            });
        };
        finishConfirmation = finish;
        dialog.addEventListener("submit", (event) => {
            event.preventDefault();
            finish(event.submitter?.value || "cancel");
        }, { signal });
        dialog.addEventListener("cancel", (event) => {
            event.preventDefault();
            finish("cancel");
        }, { signal });
        dialog.addEventListener("close", () => {
            if (!dialog.open) finish("cancel");
        }, { signal });
        dialog.showModal();
        rerenderIcons();
    });
}

export function dismissConfirmation() {
    finishConfirmation?.("cancel");
}

export function clearFieldFeedback(field) {
    if (!field?.hasAttribute("aria-invalid")) return;
    const message = byId(field.getAttribute("aria-describedby"));
    if (message) {
        message.hidden = true;
        message.textContent = "";
    }
    field.removeAttribute("aria-invalid");
}

export function initFieldFeedback() {
    for (const field of document.querySelectorAll("[data-required-message]")) {
        const message = byId(field.getAttribute("aria-describedby"));
        if (!message) continue;

        field.addEventListener("invalid", (event) => {
            event.preventDefault();
            const { requiredMessage, invalidMessage } = field.dataset;
            message.textContent = field.validity.valueMissing || !invalidMessage ? requiredMessage : invalidMessage;
            message.hidden = false;
            field.setAttribute("aria-invalid", "true");
            field.focus();
        });
        field.addEventListener("input", () => {
            if (field.validity.valid) clearFieldFeedback(field);
        });
    }
}

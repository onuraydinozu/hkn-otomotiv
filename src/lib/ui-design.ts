"use client";

export type UiDesignMode = "classic" | "nova" | "apex";

const STORAGE_KEY = "hkn_ui_design_mode";
const PROMPT_DISMISSED_KEY = "hkn_ui_design_prompt_seen";

export function getUiDesignMode(): UiDesignMode {
    if (typeof window === "undefined") return "classic";
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === "nova" || saved === "classic" || saved === "apex") {
            return saved;
        }
    } catch {
        // ignore storage errors
    }
    return "classic";
}

export function setUiDesignMode(mode: UiDesignMode): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(STORAGE_KEY, mode);
        localStorage.setItem(PROMPT_DISMISSED_KEY, "true");
        document.cookie = `hkn_ui_mode=${mode}; path=/; max-age=31536000; SameSite=Lax`;
        window.dispatchEvent(new CustomEvent("hkn_ui_design_changed", { detail: mode }));
    } catch {
        // ignore storage errors
    }
}

export function hasSeenDesignPrompt(): boolean {
    if (typeof window === "undefined") return true;
    try {
        return localStorage.getItem(PROMPT_DISMISSED_KEY) === "true";
    } catch {
        return true;
    }
}

export function markDesignPromptSeen(): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(PROMPT_DISMISSED_KEY, "true");
    } catch {
        // ignore
    }
}

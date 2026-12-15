export type Appearance = "light" | "dark";

const KEY = "appearance";

/** The saved choice, else the system's. Storage can be unavailable (private mode). */
export const initialAppearance = (): Appearance => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Fall through to the system preference.
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

/** Marks <html> too, so the page behind the app (overscroll, scrollbars) matches. */
export const applyAppearance = (appearance: Appearance) => {
  document.documentElement.classList.toggle("dark", appearance === "dark");
  try {
    localStorage.setItem(KEY, appearance);
  } catch {
    // The choice just won't persist.
  }
};

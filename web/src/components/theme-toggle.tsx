"use client";

/** Follows the system until somebody presses this. Pressing it again goes back to the system. */
export function ThemeToggle() {
  function toggle() {
    const { dataset } = document.documentElement;
    const system = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    const next = (dataset.theme ?? system) === "dark" ? "light" : "dark";
    if (next === system) delete dataset.theme;
    else dataset.theme = next;
    try {
      if (next === system) localStorage.removeItem("theme");
      else localStorage.setItem("theme", next);
    } catch {
      // Storage can be turned off. The choice then lasts until the page is closed.
    }
  }

  return (
    <button type="button" onClick={toggle} className="needs-script plain-link cursor-pointer">
      <span className="dark:hidden">Switch to dark</span>
      <span className="hidden dark:inline">Switch to light</span>
    </button>
  );
}

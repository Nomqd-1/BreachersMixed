"use strict";

const THEME_STORAGE_KEY = "breachers-scrim-theme";

function readTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch (_) {
    return "light";
  }
}

function applySavedTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";

  const toggle = document.getElementById("theme-toggle");
  const icon = document.getElementById("theme-toggle-icon");
  const label = document.getElementById("theme-toggle-label");
  if (toggle) toggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  if (icon) icon.textContent = dark ? "☀" : "☾";
  if (label) label.textContent = dark ? "Light" : "Dark";

  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = dark ? "#111827" : "#f5f8ff";
}

applySavedTheme(readTheme());

function createOrGetThemeToggle() {
  let toggle = document.getElementById("theme-toggle");
  if (!toggle) {
    toggle = document.createElement("button");
    toggle.id = "theme-toggle";
    toggle.className = "theme-toggle";
    toggle.type = "button";
    toggle.title = "Switch theme";
    toggle.innerHTML = '<span class="theme-toggle-icon" id="theme-toggle-icon" aria-hidden="true">☾</span><span class="theme-toggle-label" id="theme-toggle-label">Dark</span>';
    document.body.append(toggle);
  }

  toggle.onclick = () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applySavedTheme(nextTheme);
    try { localStorage.setItem(THEME_STORAGE_KEY, nextTheme); } catch (_) {}
  };
  applySavedTheme(document.documentElement.dataset.theme || readTheme());
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", createOrGetThemeToggle, { once: true });
} else {
  createOrGetThemeToggle();
}

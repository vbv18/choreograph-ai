// index.html applies the saved theme before first paint, using the same key
const THEME_KEY = "theme";

export function getTheme() {
  return document.documentElement.dataset.theme || "system";
}

export function setTheme(theme) {
  if (theme === "system") {
    delete document.documentElement.dataset.theme;
    localStorage.removeItem(THEME_KEY);
    return;
  }

  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
}

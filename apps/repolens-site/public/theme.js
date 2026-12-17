// Restore the palette before the stylesheet loads, even when the OS uses light mode.
(() => {
  const key = "repolens.theme";
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');

  function apply(value) {
    const light = value === "light";
    root.dataset.theme = light ? "light" : "dark";
    themeColor.content = light ? "#91d9ff" : "#080916";
    const button = document.querySelector("#theme");
    if (button) {
      button.title = light ? "Switch to dark theme" : "Switch to light theme";
      button.setAttribute("aria-label", button.title);
    }
  }

  let saved;
  try {
    saved = localStorage.getItem(key);
  } catch {
    // Private browsing can block storage access.
  }
  apply(saved);

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector("#theme");
    apply(root.dataset.theme);
    button.hidden = false;
    button.onclick = () => {
      apply(root.dataset.theme === "dark" ? "light" : "dark");
      try {
        localStorage.setItem(key, root.dataset.theme);
      } catch {
        // Keep the current page usable when the browser refuses writes.
      }
    };
  });

  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
})();

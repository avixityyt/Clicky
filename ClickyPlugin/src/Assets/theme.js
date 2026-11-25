(() => {
  const storageKey = "clicky.theme";
  const root = document.documentElement;
  root.dataset.theme = window.localStorage.getItem(storageKey) || "dark";
  const buttons = Array.from(document.querySelectorAll("[data-theme-toggle]"));
  const sunIcon = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <circle cx="12" cy="12" r="4"></circle>
      <path d="M12 2v2"></path>
      <path d="M12 20v2"></path>
      <path d="M4.93 4.93l1.41 1.41"></path>
      <path d="M17.66 17.66l1.41 1.41"></path>
      <path d="M2 12h2"></path>
      <path d="M20 12h2"></path>
      <path d="M4.93 19.07l1.41-1.41"></path>
      <path d="M17.66 6.34l1.41-1.41"></path>
    </svg>`;
  const moonIcon = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"></path>
    </svg>`;

  function getTheme() {
    return root.dataset.theme === "light" ? "light" : "dark";
  }

  function applyTheme(theme) {
    root.dataset.theme = theme;
    window.localStorage.setItem(storageKey, theme);

    for (const button of buttons) {
      const darkMode = theme === "dark";
      button.innerHTML = `${darkMode ? sunIcon : moonIcon}<span class="sr-only">${darkMode ? "Switch to light mode" : "Switch to dark mode"}</span>`;
      button.setAttribute("aria-label", darkMode ? "Switch to light mode" : "Switch to dark mode");
    }
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      applyTheme(getTheme() === "dark" ? "light" : "dark");
    });
  }

  applyTheme(getTheme());
})();

(() => {
  const header = document.querySelector('.site-header');
  const nav = header?.querySelector('.site-nav');
  const actions = header?.querySelector('.header-actions');
  if (!nav || !actions) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'mobile-menu-toggle';
  toggle.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  toggle.setAttribute('aria-label', 'Open menu');
  nav.id = 'primary-navigation';
  toggle.setAttribute('aria-controls', nav.id);
  toggle.setAttribute('aria-expanded', 'false');
  const cta = actions.querySelector('a.button');
  if (cta) {
    const copy = cta.cloneNode(true);
    copy.classList.add('mobile-nav-cta');
    nav.append(copy);
  }
  actions.append(toggle);
  header.classList.add('mobile-nav-ready');
  function close() {
    header.classList.remove('menu-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  toggle.setAttribute('aria-label', 'Open menu');
  }
  toggle.addEventListener('click', () => {
    const open = !header.classList.contains('menu-open');
    header.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.innerHTML = open ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  header.addEventListener('keydown', event => {
    if (event.key === 'Escape' && header.classList.contains('menu-open')) {
      close(); toggle.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!event.composedPath().includes(header)) close();
  });
  nav.addEventListener('click', event => {
    if (event.target.closest('a')) close();
  });
  matchMedia('(max-width: 760px)').addEventListener('change', close);
})();

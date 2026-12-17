// Swap only the page content when moving between pages, so the background
// (the spiral and colour haze) never reloads and keeps moving.
(() => {
  const paths = ['/', '/about', '/contact'];
  const clean = p => p.replace(/index\.html$/, '').replace(/(.)\/$/, '$1');
  let shown = clean(location.pathname);
  let latest = 0;

  async function show(url, push) {
    const turn = ++latest;
    try {
      const res = await fetch(url.pathname);
      if (!res.ok) throw new Error(res.status);
      const next = new DOMParser().parseFromString(await res.text(), 'text/html');
      if (turn !== latest) return; // a newer tap won
      if (push) history.pushState(null, '', url);
      shown = clean(url.pathname);
      document.title = next.title;
      document.head.querySelector('style').textContent = next.head.querySelector('style').textContent;
      for (const tag of ['header', 'main', 'footer']) {
        document.querySelector(tag).replaceWith(document.importNode(next.querySelector(tag), true));
      }
      if (push) window.scrollTo(0, 0);
    } catch {
      location.href = url.href; // fall back to a normal page load
    }
  }

  addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || a.target || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = new URL(a.href);
    if (url.origin !== location.origin || !paths.includes(clean(url.pathname))) return;
    e.preventDefault();
    if (clean(url.pathname) !== shown) show(url, true);
    else latest++;
  });

  addEventListener('popstate', () => {
    if (clean(location.pathname) !== shown) show(new URL(location.href), false);
  });
})();

// "In my ears": most played artists over the last 30 days. A daily GitHub job
// saves them to data/artists.json (see scripts/fetch-artists.mjs).
// The hand-written list in the page stays if there's no data.
(() => {
  async function monthly() {
    const res = await fetch('/data/artists.json');
    if (!res.ok) throw new Error(res.status);
    return (await res.json()).artists;
  }

  let data;
  function load() {
    return (data ||= monthly().catch(err => {
      data = undefined; // try again on the next visit to the page
      throw err;
    }));
  }

  // Fill an element once. The hand-written content stays if there's no data.
  async function fill(el, update) {
    if (!el || el.dataset.live) return;
    el.dataset.live = 'yes';
    try {
      const artists = await load();
      if (artists.length) update(el, artists);
    } catch {}
  }

  function render() {
    fill(document.querySelector('ul.artists'), (list, artists) => {
      list.replaceChildren(...artists.map(a => {
        const li = document.createElement('li');
        li.textContent = a.name;
        li.dataset.plays = `${a.count} ${a.count === 1 ? 'play' : 'plays'}`;
        li.tabIndex = 0; // lets a tap show the count on phones
        return li;
      }));
      const label = list.previousElementSibling;
      if (label) label.textContent = 'Refreshed monthly:';
    });

    // "On repeat" on the home page: the top two
    fill(document.querySelector('[data-top-artists]'), (box, artists) => {
      if (artists.length < 2) return;
      box.replaceChildren(...artists.slice(0, 2).map(a => {
        const link = document.createElement('a');
        link.className = 'band';
        link.href = a.url?.startsWith('https://open.spotify.com/')
          ? a.url : `https://open.spotify.com/search/${encodeURIComponent(a.name)}`;
        link.target = '_blank';
        link.rel = 'noopener';
        const arrow = document.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '\u2197';
        link.append(`${a.name} `, arrow);
        return link;
      }));
    });
  }

  new MutationObserver(render).observe(document.body, { childList: true });
  render();
})();

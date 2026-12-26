// "In my ears": most played artists over the last 30 days, from ListenBrainz.
// The hand-written list in the page stays if there's no data.
(() => {
  const users = ['zupyx', 'zupppyx'];
  const top = 8;

  async function listens(user, since) {
    const all = [];
    let before = '';
    for (let page = 0; page < 100; page++) {
      let res = await fetch(`https://api.listenbrainz.org/1/user/${encodeURIComponent(user)}/listens?count=100${before}`);
      if (res.status === 429) { // rate limited: wait, then redo this page
        await new Promise(r => setTimeout(r, 1000 * (Number(res.headers.get('X-RateLimit-Reset-In')) || 10)));
        continue;
      }
      if (!res.ok) throw new Error(res.status);
      const batch = (await res.json()).payload.listens;
      const recent = batch.filter(l => l.listened_at >= since);
      all.push(...recent);
      if (!batch.length || recent.length < batch.length) break;
      before = `&max_ts=${batch[batch.length - 1].listened_at}`;
    }
    return all;
  }

  async function monthly() {
    const since = Math.floor(Date.now() / 1000) - 30 * 86400;
    const plays = new Map();
    for (const l of (await Promise.all(users.map(u => listens(u, since)))).flat()) {
      const meta = l.track_metadata;
      const names = meta.additional_info?.artist_names || [meta.artist_name];
      for (const name of new Set(names)) {
        const key = name.toLowerCase();
        const entry = plays.get(key) || { name, count: 0 };
        entry.count++;
        plays.set(key, entry);
      }
    }
    return [...plays.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, top);
  }

  let data;
  async function render() {
    const list = document.querySelector('ul.artists');
    if (!list || list.dataset.live) return;
    list.dataset.live = 'yes';
    try {
      const artists = await (data ||= monthly());
      if (!artists.length) return;
      list.replaceChildren(...artists.map(a => {
        const li = document.createElement('li');
        li.textContent = a.name;
        li.title = `${a.count} ${a.count === 1 ? 'play' : 'plays'}`;
        return li;
      }));
      const label = list.previousElementSibling;
      if (label) label.textContent = 'Most played this month:';
    } catch {
      data = undefined; // try again on the next visit to the page
    }
  }

  new MutationObserver(render).observe(document.body, { childList: true });
  render();
})();

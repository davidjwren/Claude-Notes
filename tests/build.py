"""Two-device sync tests for the Notes page.

    python3 tests/build.py <path to the page's .html>     # writes tests/out/index.html
    python3 -m http.server 8766 --bind 127.0.0.1 --directory tests
    open http://127.0.0.1:8766/sync.test.html             # runs the cases and lists PASS / FAIL

The built copy is the real page plus a stand-in for window.claude. Its store lives in localStorage and is shared between
frames through a BroadcastChannel, so two iframes behave as two devices on one database. ?dev=<name> gives each frame its
own browser storage (settings, queued drafts). In a frame:
  __offline(true)   this device hears no remote changes and its reads and writes reject 'unavailable'
                    (an assumption: the real store may leave a write pending instead of rejecting it)
  __cachedFirst     {path: data} a listener on that path first delivers this as a cached (fromCache) copy
  __t               the page's own functions and a state() summary, for the tests to drive
"""
import sys, pathlib
page = pathlib.Path(sys.argv[1]).read_text()
stub = r'''<script>
(() => {
  const KEY = 'fake-db', dev = new URLSearchParams(location.search).get('dev') || '', P = Storage.prototype, gi = P.getItem, si = P.setItem;
  const own = k => k.startsWith('cn-') ? dev + ':' + k : k;
  P.getItem = function (k) { return gi.call(this, own(k)); }; P.setItem = function (k, v) { return si.call(this, own(k), v); };
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}'), bc = new BroadcastChannel(KEY), L = new Set();
  let off = false, V = load();
  const view = () => off ? V : (V = load());
  const fire = () => queueMicrotask(() => L.forEach(f => f()));
  bc.onmessage = () => { if (!off) fire(); };
  window.__offline = v => { off = v; if (!v) fire(); };
  window.__cachedFirst = {};
  const down = () => Promise.reject({ code: 'unavailable' });
  const put = fn => { if (off) return down(); const s = load(); fn(s); localStorage.setItem(KEY, JSON.stringify(s)); bc.postMessage(1); fire(); return Promise.resolve(); };
  const snap = (p, s, cache) => ({ metadata: { hasPendingWrites: false, fromCache: cache }, id: p.split('/').pop(), exists: p in s, data: () => p in s ? structuredClone(s[p]) : undefined });
  const dsnap = p => snap(p, view(), off);
  const doc = p => ({
    get: () => off ? down() : Promise.resolve(dsnap(p)),
    set: d => put(s => { s[p] = structuredClone(d); }),
    update: d => put(s => { if (!(p in s)) throw { code: 'invalid_argument' }; s[p] = { ...s[p], ...structuredClone(d) }; }),
    delete: () => put(s => { delete s[p]; }),
    onSnapshot(cb) {
      const f = () => cb(dsnap(p)), c = window.__cachedFirst[p]; L.add(f);
      if (c) { delete window.__cachedFirst[p]; queueMicrotask(() => cb(snap(p, { [p]: c }, true))); setTimeout(f, 50); } else queueMicrotask(f);
      return () => L.delete(f);
    },
  });
  const cmp = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '==': (a, b) => a === b };
  const query = (c, o) => {
    const run = () => {
      let r = Object.keys(view()).filter(k => k.startsWith(c + '/') && k.split('/').length === c.split('/').length + 1).map(dsnap);
      for (const [f, op, v] of o.w) r = r.filter(d => cmp[op](d.data()[f], v));
      if (o.f) r.sort((a, b) => (a.data()[o.f] < b.data()[o.f] ? -1 : a.data()[o.f] > b.data()[o.f] ? 1 : 0) * (o.d === 'desc' ? -1 : 1));
      return { docs: r.slice(0, o.n), metadata: { fromCache: off } };
    };
    return { orderBy: (f, d) => query(c, { ...o, f, d }), where: (f, op, v) => query(c, { ...o, w: [...o.w, [f, op, v]] }), limit: n => query(c, { ...o, n }),
      get: () => off ? down() : Promise.resolve(run()), onSnapshot(cb) { const f = () => cb(run()); L.add(f); queueMicrotask(f); return () => L.delete(f); } };
  };
  const svc = { db: { doc, collection: c => query(c, { w: [], n: 1e9 }) }, user: { isOwner: async () => true } };
  window.claude = { use: async k => svc[k] || null };
})();
</script>
'''
hook = "async function flush() { if (dirty) await save(); while (saving) await saving; }"
assert page.count(hook) == 1, 'the page no longer has the flush() line the test hook is attached to'
page = page.replace(hook, hook + """
window.__t = { openNote, save, onEdit, setMode, newNote, flush, tickTask, $, resync: typeof resync === 'function' ? resync : () => {},
  orwell: typeof owAI === 'undefined' ? null : { OW, owAI, aiAvailable, get on() { return owOn; }, get found() { return owF; } },
  state: () => ({ connected, dirty, mode, id: current && current.id, titles: notes.map(n => n.title), body: $('body').value, saved: $('saved').textContent,
    conflict: !$('conflict').hidden, sync: ($('sync') || {}).textContent || '' }) };""")
i = page.index('<script')
out = pathlib.Path(__file__).parent / 'out'; out.mkdir(exist_ok=True)
(out / 'index.html').write_text(page[:i] + stub + page[i:])
print('built', out / 'index.html')

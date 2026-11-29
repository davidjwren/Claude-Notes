# Applies the sync fix to a copy of the published Notes page: python3 apply_sync_fix.py <in.html> <out.html>
# Every replacement must match exactly once, so it fails loudly if the page has moved on.
import sys, pathlib
src, dst = sys.argv[1], sys.argv[2]
page = pathlib.Path(src).read_text()

def rep(old, new, count=1):
    global page
    assert page.count(old) == count, (page.count(old), old[:90])
    page = page.replace(old, new)

# 1. Sync status line in the sidebar footer
rep('''      <div id="backup" class="backup"></div>''',
    '''      <div id="sync" class="backup" role="status" title="Whether this device’s changes have reached the notes database"></div>
      <div id="backup" class="backup"></div>''')

# 2. Conflict banner: both versions are kept, so it reports rather than asks
rep('''<div id="conflict" class="conflict" hidden>This note changed on another device. <button id="theirs" class="btn" type="button">Load theirs</button><button id="mine" class="btn ghost" type="button">Keep mine</button></div>''',
    '''<div id="conflict" class="conflict" role="alert" hidden><span id="conflictmsg"></span> <button id="keptopen" class="btn" type="button">Open my version</button><button id="keptok" class="btn ghost" type="button">Dismiss</button></div>''')
rep('''$('mine').addEventListener('click', () => { remote = null; $('conflict').hidden = true; dirty = true; save(); });''',
    '''$('keptok').addEventListener('click', () => { $('conflict').hidden = true; });''')
i = page.index("$('theirs').addEventListener('click'"); j = page.index('\n', i)
page = page[:i] + "$('keptopen').addEventListener('click', () => { if (kept) openNote(kept); });" + page[j:]

# 3. State
rep('''saving = null, queued = false, timer = null, remote = null;''',
    '''saving = null, queued = false, timer = null, kept = null, fresh = false, syncErr = '', draining = false;''')
rep('''  $('conflict').hidden = true; remote = null; dirty = false;''', '''  $('conflict').hidden = true; dirty = false;''')

# 4. Live updates to the open note: ignore unconfirmed (cached) copies, never drop unsaved text, log a dead listener
i = page.index('function watchBody(id) {'); j = page.index('function loadEditor(id, idx, text, isNew) {')
page = page[:i] + r'''/* Sync. The notes database is last-write-wins with no transactions, so the page does the checking itself:
   - each open note remembers `base`, the `updated` stamp of the saved version its text came from;
   - push() reads the saved version before writing and, if it has moved on and differs, keeps both: the saved version stays in the note
     and this device's text becomes a new note titled "… (conflicted copy, date time)";
   - an edit that could not be uploaded waits in this browser (drafts) and goes through the same check when the connection returns;
   - failures are logged (console and the last 50 lines in this browser, under cn-synclog) and shown in the sidebar footer. */
const syncLog = (what, e) => { const line = new Date().toISOString() + ' ' + what + (e ? ' (' + errCode(e) + (e.message ? ': ' + e.message : '') + ')' : ''); console.warn('[notes sync] ' + line); store.set('synclog', [...store.get('synclog', []), line].slice(-50)); };
const lerr = what => e => { syncErr = what + ' stopped updating (' + errCode(e) + '); reload the page'; syncLog(what + ' listener stopped', e); renderSync(); };
const drafts = () => store.get('drafts', {}), dropDraft = id => { const d = drafts(); if (id in d) { delete d[id]; store.set('drafts', d); } };
function renderSync() {
  if (!db) return;
  const n = Object.keys(drafts()).length, off = !navigator.onLine || !fresh;
  $('sync').textContent = syncErr ? 'Sync error: ' + syncErr : !connected ? 'Connecting…' : off ? 'Offline: ' + (n || dirty ? 'changes will upload when the connection returns' : 'showing the last copy loaded') : saving || dirty || n ? 'Syncing…' : 'Synced';
  $('sync').classList.toggle('bad', !!syncErr || (connected && off));
}
/* Upload one edit e = {id, isNew, enc, created, source, base, title, tags, keywords, text}. Resolves {id, stamp, enc, ix, theirs}: `theirs` is set
   when the saved version had changed, in which case the edit went to a new note (id) and the saved version was left alone. */
async function push(e) {
  // A note that is encrypted, or tagged into an encrypted folder, is stored as one blob; its index record keeps no title, keywords, links or other tags
  const enc = canEnc && (e.enc || inEnc(e.tags)); if (enc && !vaultKey) throw { code: 'locked' };
  let id = e.id, isNew = e.isNew, title = e.title, theirs = null;
  if (!isNew) {
    const s = await db.doc('bodies/' + id).get(), d = s.exists ? s.data() : null;
    if (!d) isNew = true; // deleted on another device (it is in Recently deleted there): this edit puts the note back rather than losing the text
    else if (d.updated !== e.base) {
      let t = d.text || ''; if (t.startsWith(ENC)) t = (await decBlob(t)).text || '';
      if (t !== e.text) { theirs = { text: t, updated: d.updated }; id = newId(); isNew = true; title = (title || 'Untitled') + ' (conflicted copy, ' + dMonY() + ' ' + fmtTime(Date.now()) + ')'; }
    }
  }
  const stamp = new Date().toISOString(), links = linksIn(e.text, id); ownStamps.add(stamp);
  const ix = enc ? { title: 'Locked note', tags: e.tags.filter(t => inEnc([t])), keywords: [], links: [], summary: '', words: 0, enc: true } : { title, tags: e.tags, keywords: e.keywords, links, words: wordCount(e.text) };
  await db.doc('bodies/' + id).set({ text: enc ? await encBlob({ title, tags: e.tags, keywords: e.keywords, links, text: e.text }) : e.text, updated: stamp });
  if (isNew) await db.doc('notes/' + id).set({ summary: '', ...ix, source: e.source, created: theirs ? stamp : e.created, updated: stamp, summarised: null, pinned: false });
  else await db.doc('notes/' + id).update({ ...ix, updated: stamp });
  if (enc) plain.set(id, { title, tags: e.tags, keywords: e.keywords, links });
  dropDraft(e.id); fresh = true;
  if (theirs) syncLog('conflict on "' + (e.title || 'Untitled') + '" (' + e.id + '): both versions kept, this device’s as ' + id);
  return { id, stamp, enc, ix, theirs };
}
// Edits that never reached the database (offline, or the page was closed first) are uploaded when it can be reached again
async function flushDrafts() {
  if (draining || !connected || readOnly) return; draining = true;
  try {
    for (const e of Object.values(drafts())) {
      if (current && current.id === e.id && (dirty || saving)) continue; // the open editor has newer text and saves it itself
      try {
        const r = await push(e), name = '“' + (e.title || 'Untitled') + '”'; bodies.set(r.id, e.text);
        if (r.theirs) showMove(name + ' changed on another device while this one was offline. Both versions were kept; this device’s is the “conflicted copy”.', null, true);
        else { showMove('Offline changes to ' + name + ' uploaded.'); if (current && current.id === e.id && !dirty) { current.base = r.stamp; current.isNew = false; $('body').value = e.text; mode === 'read' ? renderReader() : renderPv(); } }
      } catch (err) { syncLog('queued edit to ' + e.id + ' not uploaded', err); if (errCode(err) === 'unavailable') { fresh = false; break; } }
    }
  } finally { draining = false; renderSync(); }
}
// A saved version of the open note, from the live listener or a re-read: shown at once unless this device has unsaved text (then save() keeps both)
async function applyRemote(id, s) {
  if (!current || current.id !== id || !s.exists || s.metadata.hasPendingWrites || s.metadata.fromCache) return;
  const d = { ...s.data() }; if (!d.updated || ownStamps.has(d.updated) || d.updated === current.base) return;
  if ((d.text || '').startsWith(ENC)) { if (!vaultKey) return; try { d.text = (await decBlob(d.text)).text || ''; } catch (e) { return; } if (!current || current.id !== id) return; }
  if (dirty || saving) return;
  current.base = d.updated; bodies.set(id, d.text || '');
  if (d.text === $('body').value) return;
  $('body').value = d.text || ''; mode === 'read' ? renderReader() : renderPv(); setSaved('Updated from another device');
}
function watchBody(id) {
  if (current.unsub) current.unsub();
  current.unsub = db.doc('bodies/' + id).onSnapshot(s => applyRemote(id, s), lerr('The open note'));
}
// Back in the foreground or back online: the live listener may have been silent meanwhile, so read the open note again and upload anything queued
async function resync() {
  if (!db || !connected) return;
  renderSync(); flushDrafts();
  const c = current; if (!c || c.isNew || dirty || saving) return;
  try { await applyRemote(c.id, await db.doc('bodies/' + c.id).get()); } catch (e) { syncLog('re-reading the open note failed', e); }
}
''' + page[j:]
rep('''    if (d.updated) ownStamps.add(d.updated);\n''', '')
rep('''    loadEditor(id, meta, text, false);''', '''    loadEditor(id, meta, text, false); current.base = d.updated;''')

# 5. Saving goes through push(): check first, keep both on a conflict, queue the edit until it has uploaded
i = page.index('async function save() {'); j = page.index('async function flush() {')
page = page[:i] + r'''async function save() {
  clearTimeout(timer);
  if (!current || !dirty || readOnly) return saving;
  if (saving) { queued = true; return saving; }
  dirty = false;
  const c = current, text = $('body').value, title = $('title').value.trim();
  const { tags, trimmed } = parseTags($('tags').value), keywords = parseList($('kw').value);
  const e = { id: c.id, isNew: c.isNew, enc: c.enc, created: c.created, source: c.source, base: c.base, title, tags, keywords, text };
  // shortcut: an encrypted note is not queued in the browser, where the draft would sit unencrypted; it only retries while the page stays open. Upgrade by encrypting drafts with the vault key.
  if (!(canEnc && (c.enc || inEnc(tags)))) store.set('drafts', { ...drafts(), [c.id]: e });
  setSaved('Saving…');
  saving = (async () => {
    try {
      await 0; // so that a throw below happens after `saving` is set, and the finally can clear it
      const r = await push(e); if (!syncErr.startsWith('The ')) syncErr = ''; // a dead listener ("The … stopped updating") stays flagged until reload
      if (r.enc && !r.theirs) c.enc = true;
      if (r.theirs) { // the saved version had changed: it stays in the note, and this device's text is now the note r.id
        bodies.set(r.id, text); kept = r.id;
        const msg = 'This note was changed on another device while it was being edited here. Both versions were kept: this one is the other device’s, and yours is saved as a “conflicted copy” beside it.';
        showMove(msg, null, true); // said here as well as in the banner, which goes when another note is opened
        if (current === c && $('body').value !== text) dirty = true; // more was typed meanwhile: the next save goes through the same check
        else if (current === c) {
          c.base = r.theirs.updated; bodies.set(c.id, r.theirs.text); $('body').value = r.theirs.text;
          const n = indexOf(c.id); if (n) { $('title').value = n.title || ''; $('tags').value = (n.tags || []).join(', '); $('kw').value = (n.keywords || []).join(', '); }
          $('conflictmsg').textContent = msg; $('conflict').hidden = false; mode === 'read' ? renderReader() : renderPv(); setSaved('Both versions kept', true);
        }
        return;
      }
      const wasNew = c.isNew; c.base = r.stamp;
      if (c.isNew) { c.isNew = false; if (current === c) { watchBody(c.id); setHash(c.id); } }
      bodies.set(c.id, text); logAct({ edited: { [c.id]: topOf(r.ix.tags) } }); if (r.enc) renderPagebar();
      const dup = wasNew && title && notes.some(n => n.id !== c.id && (n.title || '').toLowerCase() === title.toLowerCase());
      if (current === c) setSaved(dup ? 'Saved. Another note is already called “' + title + '”.' : trimmed ? 'Saved; tags trimmed to 4 levels' : 'Saved ' + fmtTime(r.stamp), dup || trimmed);
    } catch (err) {
      const code = errCode(err); if (current === c) dirty = true;
      syncLog('save of ' + c.id + ' failed', err);
      if (code === 'unavailable') { fresh = false; setSaved('Not saved yet; retrying', true); setTimeout(save, 4000); }
      else if (code === 'quota_exceeded') { syncErr = 'the notes database is full'; setSaved('Not saved: the notes database is full.', true); }
      else if (code === 'locked') setSaved('Not saved yet: unlock encryption (the padlock at the foot of the sidebar) to save this note.', true);
      else if (code === 'revoked' || code === 'invalid_argument') { syncErr = 'saving is not allowed here (' + code + ')'; readOnly = true; setMode('read'); setSaved('Read-only: saving is not allowed here (' + code + ')', true); }
      else { syncErr = 'a note was not saved (' + code + ')'; setSaved('Not saved (' + code + '). Copy your text before leaving.', true); }
    } finally { saving = null; renderSync(); if (queued) { queued = false; save(); } }
  })();
  renderSync();
  return saving;
}
''' + page[j:]
rep('''  dirty = true; setSaved('Editing…');''', '''  dirty = true; setSaved('Editing…'); renderSync();''')

# 5b. Other places that touch the open note
rep("""bodies.set(id, text); if (current && current.id === id) { current.enc = on; $('tags').value = m.tags.join(', '); }""",
    """bodies.set(id, text); if (current && current.id === id) { current.enc = on; current.base = stamp; $('tags').value = m.tags.join(', '); }""")
rep("""  current = null; setSaved(''); $('undoai').hidden = true; setHash(''); setChat(false);""",
    """  current = null; $('conflict').hidden = true; setSaved(''); $('undoai').hidden = true; setHash(''); setChat(false);""")

rep("""    if (c && current === c) { current = null; setSaved('');""", """    if (c && current === c) { current = null; $('conflict').hidden = true; setSaved('');""")

# 6. Foreground and connection changes
rep('''document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (dirty) save(); flushAct(); } });''',
    '''document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (dirty) save(); flushAct(); } else resync(); });
window.addEventListener('online', resync);
window.addEventListener('offline', () => { fresh = false; renderSync(); });''')

# 7. The notes list listener reports freshness; listeners no longer fail in silence
rep('''    if (!snap.metadata.fromCache) { clearTimeout(loading); connected = true; $('quicksave').disabled = !$('quick').value.trim(); }''',
    '''    fresh = !snap.metadata.fromCache;
    if (fresh) { clearTimeout(loading); connected = true; $('quicksave').disabled = !$('quick').value.trim(); flushDrafts(); }
    renderSync();''')
rep('''  }, e => { clearTimeout(loading); $('backup').textContent = 'Notes unavailable (' + errCode(e) + ')'; $('backup').classList.add('bad'); });''',
    '''  }, e => { clearTimeout(loading); $('backup').textContent = 'Notes unavailable (' + errCode(e) + ')'; $('backup').classList.add('bad'); lerr('The notes list')(e); });''')
n = 0
out = []
for line in page.split('\n'):
    if line.startswith("  db.doc('meta/") and line.endswith(", () => {});"):
        line = line[:-len("() => {});")] + "e => syncLog('" + line.split("'")[1] + " listener stopped', e));"; n += 1
    out.append(line)
assert n >= 5, n
page = '\n'.join(out)
import re; assert not re.search(r'\bremote\b', page), 'leftover use of remote'
pathlib.Path(dst).write_text(page)
print('patched', len(page), 'bytes')

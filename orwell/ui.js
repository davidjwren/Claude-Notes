/* Orwell mode, the page side. OW (above) finds the passages; here they are painted over the live editor with the CSS Custom
   Highlight API, which leaves the editor's own markup and caret arithmetic alone, and explained in #owpop.
   Kept on this device: cn-orwell (on or off), cn-owkeep (findings kept as they are, by note), cn-owwords (your own words to flag). */
let owOn = false, owF = [], owShown = [], owPin = false, owT = 0, owLast = '', owCtl = null, owChk = null, owRw = null, owAnchor = null;
const owAI = {}; // Claude's findings by note id, held as quotes and found again in the text at each paint; gone on reload
const OW_LABEL = { '': 'Cut it', ', ': 'Comma', '; ': 'Semicolon', '\n\n': 'Break here' };

function orwellPaint() {
  if (!window.Highlight) return;
  owHide();
  const on = owOn && pvOn && mode === 'edit' && !!current && !readOnly, pv = $('pv');
  $('owbtn').ariaChecked = String(owOn); $('owbar').hidden = !on; owF = [];
  for (const k of 'wfspb') CSS.highlights.delete('ow-' + k);
  if (!on) return;
  $('owai').hidden = !sample;
  const text = $('body').value, keep = new Set(store.get('owkeep', {})[current.id] || []), fs = OW.find(text, store.get('owwords', []));
  for (const c of owAI[current.id] || []) { const a = text.indexOf(c.quote), b = a + c.quote.length; if (a >= 0 && !fs.some(f => f.a === a && f.b === b)) fs.push({ a, b, rule: c.rule, why: c.why, opts: c.opts, k: c.rule + '|' + c.quote.toLowerCase() }); }
  // The editor's text nodes with the offset each starts at, to turn a finding's offsets into a range
  const nodes = [], w = document.createTreeWalker(pv, NodeFilter.SHOW_TEXT); let n, pos = 0;
  while ((n = w.nextNode())) { nodes.push([pos, n]); pos += n.data.length; }
  if (pos === text.length && nodes.length) {
    const at = (off, end) => { let lo = 0, hi = nodes.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (nodes[mid][0] < off || (!end && nodes[mid][0] === off)) lo = mid; else hi = mid - 1; } return [nodes[lo][1], off - nodes[lo][0]]; };
    const hl = {};
    for (const f of fs) { if (keep.has(f.k)) continue; f.r = new Range(); f.r.setStart(...at(f.a)); f.r.setEnd(...at(f.b, true)); owF.push(f); const fam = OW.RULES[f.rule][0]; (hl[fam] ||= new Highlight()).add(f.r); }
    for (const k in hl) { hl[k].priority = 'spwfb'.indexOf(k); CSS.highlights.set('ow-' + k, hl[k]); } // a word shows over the long sentence it sits in
  }
  $('owcount').textContent = owChk ? 'Claude is reading the note…' : owF.length ? owF.length + (owF.length === 1 ? ' passage to look at' : ' passages to look at') : 'Nothing flagged';
}
// The findings under a point of the screen, smallest first
function owAt(x, y) {
  const p = document.caretPositionFromPoint ? document.caretPositionFromPoint(x, y) : null, r = p || !document.caretRangeFromPoint ? null : document.caretRangeFromPoint(x, y);
  const node = p ? p.offsetNode : r && r.startContainer, off = p ? p.offset : r && r.startOffset;
  if (!node || !$('pv').contains(node)) return [];
  return owF.filter(f => f.r.isPointInRange(node, off) && [...f.r.getClientRects()].some(q => x >= q.left - 2 && x <= q.right + 2 && y >= q.top - 2 && y <= q.bottom + 2)).sort((a, b) => (a.b - a.a) - (b.b - b.a));
}
function owPlace() {
  const pop = $('owpop'), a = owAnchor; if (!a) return;
  pop.style.left = Math.max(8, Math.min(a.x - 24, innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.style.top = (a.bottom + 6 + pop.offsetHeight > innerHeight - 8 ? Math.max(8, a.top - pop.offsetHeight - 6) : a.bottom + 6) + 'px';
}
function owShow(fs, x, y, pin) {
  owShown = fs; owPin = !!pin; owRw = null; const pop = $('owpop');
  pop.innerHTML = fs.map((f, i) => { const [fam, name] = OW.RULES[f.rule];
    return `<div class="owsec" data-i="${i}"><div class="owh"><span class="owdot ${fam}"></span>${esc(name)}</div><div class="owwhy">${esc(f.why)}</div><div class="owopts">${f.opts.map((o, j) => `<button type="button" class="chip owopt" data-o="${j}">${esc(OW_LABEL[o] || (f.rule === 14 ? 'Plain text' : o))}</button>`).join('')}${sample ? '<button type="button" class="chip" data-rw>Rewrite with Claude</button>' : ''}<button type="button" class="chip" data-keep title="Leave it as it is and stop flagging it in this note">Keep</button></div></div>`; }).join('');
  const q = [...fs[0].r.getClientRects()].find(q => y >= q.top - 2 && y <= q.bottom + 2) || fs[0].r.getBoundingClientRect();
  owAnchor = { x, top: q.top, bottom: q.bottom }; pop.hidden = false; owPlace();
}
function owHide() { clearTimeout(owT); owLast = ''; owPin = false; owShown = []; owRw = null; if (owCtl) owCtl.abort(); $('owpop').hidden = true; }

async function owRewrite(f, sec) {
  const before = $('body').value, [sa, sb] = OW.scope(before, f), old = before.slice(sa, sb), para = before.slice(...OW.scope(before, { a: f.a, b: f.b, rule: 13 })), out = sec.querySelector('.owopts');
  const prompt = `You are a copy editor applying George Orwell's rules for plain English ("Politics and the English Language"). Rewrite the passage below to fix this problem.\nProblem: ${OW.RULES[f.rule][1]}. ${f.why}${f.b - f.a < sb - sa ? `\nThe words flagged: "${before.slice(f.a, f.b)}"` : ''}\n\nRules\n- Edit only. Keep every fact, figure, date, name, citation, caveat and technical term exactly, and keep any [[links]] and markdown formatting.\n- Add no claims, examples, evidence, certainty or urgency.\n- Prefer the short word, the active voice and everyday English. Cut words that add nothing. No em dashes, no "not just X but Y", no lists of three for effect.\n- Keep the original language and spelling conventions.\n- Change as little as the fix needs. If the passage cannot be improved without changing its meaning, return it unchanged.\n\nReply with the rewritten passage only: no preamble, no explanation and no quotation marks around it.\n\nNote title: ${$('title').value.trim() || '(none)'}\n${para !== old ? `\nThe paragraph it sits in, for context only:\n<<<\n${para}\n>>>\n` : ''}\nPassage:\n<<<\n${old}\n>>>`;
  const say = t => { out.innerHTML = `<span class="owwait" role="status">${esc(t)}</span>`; owPlace(); };
  owPin = true; out.innerHTML = '<span class="owwait" role="status">Claude is rewriting…</span><button type="button" class="chip" data-stop>Stop</button>'; const ctl = owCtl = new AbortController();
  try {
    const mo = modelOpts(), r = await sample(prompt, { signal: ctl.signal, ...mo }), text = String(r.text || '').trim(); logTokens('orwell', estTokens(prompt, text), mo.model);
    if (!sec.isConnected) return; // the popover closed or the note changed while Claude was working
    if (r.truncated || !text) say('Claude’s answer was cut short.');
    else if (text === old.trim()) say('Claude would leave this as it is.');
    else { owRw = { sa, sb, text, before }; out.innerHTML = `<div class="owtext">${esc(text)}</div><button type="button" class="chip owopt" data-use>Use this</button><button type="button" class="chip" data-discard>Discard</button>`; owPlace(); out.querySelector('[data-use]').focus(); }
  } catch (err) { if (sec.isConnected) say(aiError(err)); }
  if (owCtl === ctl) owCtl = null;
}
// The rules that need judgement: Claude reads the whole note and quotes what it would flag
async function owCheck() {
  if (owChk) return owChk.abort();
  if (!sample || !current) return; const id = current.id, text = $('body').value.slice(0, 40000), lab = $('owai').querySelector('span'); if (!text.trim()) return;
  const prompt = `You are a copy editor checking a note against George Orwell's rules for plain English ("Politics and the English Language"). Single words and stock phrases have already been checked by a word list. Find only what needs judgement, and give each finding one of these rule numbers:\n5 = a stale metaphor, simile or figure of speech\n6 = inflation: a claim of importance, urgency or agreement with nothing behind it, or sales language\n7 = wording staged for effect: a false range ("from X to Y"), a forced contrast, a slogan, an echo of an earlier phrase\n10 = a statement put in the negative that would be plainer in the positive\n13 = a paragraph that covers more than one topic: quote the sentence where the second topic starts\n15 = barbarous: a sentence that breaks no rule yet is ugly, unclear or hard to say aloud (a misplaced modifier, a drift of tense, a stack of nouns, a tangled order)\n\nDo not flag quotations, code, headings, link text, names, or technical and legal terms the reader needs. Flag nothing that already reads well. At most 25 findings; fewer is better.\n\nReply with only a JSON object of this shape:\n{"findings": [{"quote": "...", "rule": 15, "why": "...", "options": ["..."]}]}\n- quote: copied from the note exactly, character for character; the shortest run of words that shows the problem; never more than one sentence.\n- why: one plain sentence of at most 20 words saying what is wrong.\n- options: none, one or two replacements for the quote that keep its meaning and every fact in it. None for rule 13.\n\nNote title: ${$('title').value.trim() || '(none)'}\n\nNote:\n<<<\n${text}\n>>>`;
  owChk = new AbortController(); lab.textContent = 'Stop'; orwellPaint();
  try {
    const mo = modelOpts(), r = await sample.json(prompt, { signal: owChk.signal, ...mo, cache: false }); logTokens('orwell', estTokens(prompt, r), mo.model);
    const found = (Array.isArray(r && r.findings) ? r.findings : []).map(x => ({ quote: String(x && x.quote || ''), rule: +(x && x.rule), why: String(x && x.why || '').slice(0, 200), opts: x && x.rule == 13 ? ['\n\n'] : (Array.isArray(x && x.options) ? x.options : []).map(String).filter(o => o && o.length <= 800 && o !== x.quote).slice(0, 2) }))
      .filter(c => [5, 6, 7, 10, 13, 15].includes(c.rule) && c.why && c.quote.length > 2 && c.quote.length <= 600 && text.includes(c.quote)).slice(0, 25);
    owAI[id] = found; setSaved(found.length ? `Claude flagged ${found.length} more.` : 'Claude found nothing more to flag.');
  } catch (err) { setSaved(aiError(err), true); }
  owChk = null; lab.textContent = 'Check with Claude'; orwellPaint();
}
// Called once by the page, after the things it uses exist (this code may load from its own file, ahead of the page's script)
function owInit() {
  const pv = $('pv'), pop = $('owpop'); let raf = 0; owOn = store.get('orwell', false);
  $('owbtn').hidden = !liveOK || !window.Highlight;
  $('owbtn').addEventListener('click', () => { owOn = !owOn; store.set('orwell', owOn); if (owOn && !pvOn) $('pvbtn').click(); else orwellPaint(); });
  $('owai').addEventListener('click', owCheck);
  $('owwords').addEventListener('click', async () => { const v = await askText('Your own words to flag, with commas between', store.get('owwords', []).join(', '), 'Save'); if (v == null) return; store.set('owwords', v.split(',').map(s => s.trim()).filter(Boolean).slice(0, 200)); orwellPaint(); });
  // Hover: the suggestion opens after a pause over a highlight, and stays while the pointer is on the passage or on the suggestion
  pv.addEventListener('pointermove', e => {
    if (owPin || e.pointerType === 'touch' || !owF.length) return; const x = e.clientX, y = e.clientY;
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const fs = owAt(x, y), id = fs.map(f => f.k + f.a).join(); if (id === owLast) return;
      owLast = id; clearTimeout(owT); owT = setTimeout(() => { if (fs.length) owShow(fs, x, y); else if (!pop.matches(':hover')) owHide(); }, 300);
    });
  });
  const leave = () => { if (!owPin) { clearTimeout(owT); owT = setTimeout(() => { if (!pop.matches(':hover')) owHide(); }, 350); } };
  pv.addEventListener('pointerleave', leave); pop.addEventListener('pointerleave', leave);
  pop.addEventListener('pointerenter', () => clearTimeout(owT));
  // A click or tap on a highlight opens it and keeps it open
  pv.addEventListener('click', e => { const fs = owOn ? owAt(e.clientX, e.clientY) : []; if (fs.length) owShow(fs, e.clientX, e.clientY, true); else if (!pop.hidden) owHide(); });
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !e.target.closest('#owpop') && !pv.contains(e.target)) owHide(); });
  addEventListener('scroll', e => { if (!pop.hidden && e.target !== pop && !owCtl) owHide(); }, true);
  // Keyboard: Ctrl or Cmd + . opens the finding at the caret, or moves to the next one; Esc closes
  pv.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); owHide(); return; }
    if (!(e.metaKey || e.ctrlKey) || e.key !== '.' || !owF.length) return; e.preventDefault();
    const c = (selOf(pv) || [0])[0]; let fs = owF.filter(f => f.a <= c && c <= f.b).sort((a, b) => (a.b - a.a) - (b.b - b.a));
    if (!fs.length) { const f = owF.find(f => f.a > c) || owF[0]; setSel(pv, f.a); fs = owF.filter(g => g.a <= f.a && f.a <= g.b).sort((a, b) => (a.b - a.a) - (b.b - b.a)); }
    const q = fs[0].r.getClientRects()[0] || fs[0].r.getBoundingClientRect(); fs[0].r.startContainer.parentElement.scrollIntoView({ block: 'nearest' });
    owShow(fs, q.left + 24, q.top + 2, true); pop.querySelector('button').focus();
  });
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); owHide(); pv.focus(); } });
  pop.addEventListener('click', e => {
    const b = e.target.closest('button'), sec = b && b.closest('.owsec'), f = sec && owShown[+sec.dataset.i]; if (!f || !current) return; const text = $('body').value, d = b.dataset;
    if (d.o != null) { const [t, c] = OW.apply(text, f, f.opts[+d.o]); liveT = 0; liveChanged(t, c); } // liveT = 0: its own step in the editor's undo history
    else if ('keep' in d) { const all = store.get('owkeep', {}); all[current.id] = [...(all[current.id] || []), f.k].slice(-300); store.set('owkeep', all); orwellPaint(); pv.focus(); }
    else if ('rw' in d) owRewrite(f, sec);
    else if ('use' in d && owRw && owRw.before === text) { const { sa, sb, text: t } = owRw; liveT = 0; liveChanged(text.slice(0, sa) + t + text.slice(sb), sa + t.length); }
    else owHide(); // Stop, Discard
  });
}

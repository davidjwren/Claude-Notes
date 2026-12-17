/* Orwell mode: the instant rules. Pure text in, findings out; no page access, so node can test it (orwell/rules.test.js).
   OW.find(text, ownWords) -> [{ a, b, rule, why, opts, k }]: a and b are offsets into text, opts are replacement texts
   ('' cuts the passage), k is what Keep remembers. Rules 1 to 14 are checked here; 15 comes only from Claude. */
const OW = (() => {
  const RULES = { 1: ['w', 'Long word'], 2: ['w', 'Words to cut'], 3: ['w', 'Jargon'], 4: ['w', 'AI vocabulary'],
    5: ['f', 'Stale figure of speech'], 6: ['f', 'Inflation'], 7: ['f', 'Written for effect'], 8: ['f', 'Chatbot wrapper'],
    9: ['s', 'Passive'], 10: ['s', 'Negative form'], 11: ['s', 'Long sentence'], 12: ['s', 'Nested clauses'],
    13: ['p', 'Paragraph to split'], 14: ['p', 'Mechanical rhythm'], 15: ['b', 'Barbarous'] };
  const LONG = 30, PARA = 150; // words in a sentence, words in a paragraph

  // Verb forms: base, -s, past, -ing
  const IRR = { buy: ['buys', 'bought', 'buying'], get: ['gets', 'got', 'getting'], find: ['finds', 'found', 'finding'], dig: ['digs', 'dug', 'digging'], build: ['builds', 'built', 'building'], grow: ['grows', 'grew', 'growing'], begin: ['begins', 'began', 'beginning'], stop: ['stops', 'stopped', 'stopping'], say: ['says', 'said', 'saying'], stress: ['stresses', 'stressed', 'stressing'] };
  const forms = v => { const [head, ...tail] = v.split(' '), t = tail.length ? ' ' + tail.join(' ') : '';
    const f = IRR[head] || (/e$/.test(head) ? [head + 's', head + 'd', head.slice(0, -1) + 'ing'] : /[^aeiou]y$/.test(head) ? [head.slice(0, -1) + 'ies', head.slice(0, -1) + 'ied', head + 'ing'] : [head + 's', head + 'ed', head + 'ing']);
    return [head + t, ...f.map(x => x + t)]; };
  // Each table: phrase -> replacements split by | ('' cuts it; no entry in the popover when the value is null)
  const VERBS1 = { utilise: 'use', utilize: 'use', commence: 'start|begin', terminate: 'end|stop', endeavour: 'try', ascertain: 'find out|learn', facilitate: 'help|ease', demonstrate: 'show', purchase: 'buy', obtain: 'get', attempt: 'try', indicate: 'show|say', initiate: 'start', modify: 'change', anticipate: 'expect', elucidate: 'explain', expedite: 'speed up', necessitate: 'need', ameliorate: 'improve', optimise: 'improve', optimize: 'improve' };
  const VERBS4 = { delve: 'look|dig', foster: 'encourage|build', cultivate: 'build|grow', navigate: 'handle|work through', underscore: 'show|stress', leverage: 'use' };
  const WORDS1 = { utilisation: 'use', utilization: 'use', approximately: 'about', numerous: 'many', sufficient: 'enough', additional: 'more|extra', assistance: 'help', subsequently: 'later|then', 'prior to': 'before', 'subsequent to': 'after', 'in the event that': 'if', 'with regard to': 'about', 'with respect to': 'about|on', 'in relation to': 'about|on', regarding: 'about', methodology: 'method', functionality: 'features', optimal: 'best', modification: 'change', accordingly: 'so', consequently: 'so', nevertheless: 'but|still', notwithstanding: 'despite', aforementioned: 'this|that', remainder: 'rest', 'in excess of': 'more than', 'a number of': 'some|several', 'the majority of': 'most', 'at this point in time': 'now', 'at the present time': 'now', 'due to the fact that': 'because', 'in spite of the fact that': 'although', 'for the purpose of': 'for|to', 'in the near future': 'soon', 'has the ability to': 'can', 'is able to': 'can', 'are able to': 'can', 'in close proximity to': 'near', 'on a regular basis': 'regularly', 'with the exception of': 'except' };
  const WORDS2 = { 'in order to': 'to', 'it is important to note that': '', 'it should be noted that': '', 'it is worth noting that': '', 'needless to say,?': '', 'as a matter of fact,?': '', 'for all intents and purposes': '', 'it goes without saying that': '', 'the fact that': 'that', 'in my opinion,?': '', 'it could be argued that': '', 'it may be said that': '', 'to some extent': '', basically: '', essentially: '', actually: '', very: '', really: '', quite: '', literally: '', extremely: '', incredibly: '', arguably: '', somewhat: '', 'each and every': 'each|every', 'first and foremost': 'first', 'absolutely essential': 'essential', 'completely eliminate': 'eliminate', 'end result': 'result', 'future plans': 'plans', 'past history': 'history', 'whether or not': 'whether' };
  const WORDS3 = { 'vis-[àa]-vis': 'about|compared with', 'inter alia': 'among other things', 'per se': 'in itself|', 'ad hoc': 'one-off', 'status quo': 'present state', 'mutatis mutandis': 'with the necessary changes', 'i\\.e\\.': 'that is', 'e\\.g\\.': 'for example', 'etc\\.': null, 'per annum': 'a year', 'per diem': 'a day', 'de facto': 'in practice', 'ipso facto': 'by that fact', 'prima facie': 'at first sight', "raison d'[êe]tre": 'purpose', 'sine qua non': 'essential', 'bona fide': 'genuine', 'modus operandi': 'method', 'ceteris paribus': 'other things equal', 'quid pro quo': 'exchange', 'viz\\.': 'namely', 'going forward,?': 'from now on|', 'touch base': 'talk', 'circle back': 'return', 'deep dive': 'close look', 'low-hanging fruit': 'easy wins', 'move the needle': 'make a difference', 'paradigm shift': 'big change', 'value-add': 'benefit', stakeholders: null, learnings: 'lessons', deliverables: 'results|work', bandwidth: 'time|capacity', actionable: 'practical', 'best-in-class': 'best', 'core competenc(?:y|ies)': 'strength', ideate: 'think', operationalise: 'put into practice', incentivise: 'encourage', impactful: 'effective' };
  const WORDS4 = { tapestry: null, realm: 'field|area', paramount: 'most important|vital', crucial: 'important', pivotal: 'important|central', robust: 'strong|sound|thorough', scalable: null, 'synerg(?:y|ies)': null, holistic: 'whole|complete', multifaceted: 'complex|varied', beacon: null, testament: 'proof|sign', 'game-changer': null, 'next-level': 'better' };
  const STALE = ['at the end of the day', 'tip of the iceberg', 'level playing field', 'think(?:ing)? outside the box', 'perfect storm', 'elephant in the room', 'back to square one', 'hit the ground running', 'the bottom line', 'in a nutshell', 'tried and tested', 'double-edged sword', 'writing is on the wall', 'no stone unturned', 'grind(?:s|ing)? to a halt', 'steep learning curve', 'window of opportunity', 'rais(?:e|es|ed|ing) the bar', 'push(?:es|ed|ing)? the envelope', 'sea change', 'toe the line', "achilles['’] heel", 'swan song', 'hotbed', 'ride roughshod over', 'shoulder to shoulder', 'play(?:s|ed|ing)? into the hands of', 'axe to grind', 'grist to the mill', 'fishing in troubled waters', 'the order of the day', 'explor(?:e|es|ed|ing) every avenue', 'light at the end of the tunnel', 'bit(?:e|es|ing) the bullet', 'burning question', 'at a crossroads', 'uncharted (?:waters|territory)', 'silver bullet', 'mov(?:e|es|ed|ing) the goalposts', 'wake-up call', 'food for thought', "lion['’]s share", 'drop in the ocean', '(?:only )?time will tell', 'few and far between', 'par for the course'];
  const INFLATE = ['play(?:s|ed|ing)? an? (?:crucial|vital|key|pivotal|significant|important) role', '(?:stands? as|is|are) a testament to', 'cannot be overstated', 'now more than ever', 'world-class', 'cutting[- ]edge', 'state-of-the-art', 'groundbreaking', 'revolutionary', 'transformative', 'unprecedented', 'seamless(?:ly)?', 'unlock(?:s|ed|ing)? (?:the )?(?:full |true )?potential', 'rich (?:history|heritage|tapestry)', 'lasting legacy', 'mark(?:s|ed|ing)? a (?:significant|pivotal|major) (?:shift|moment|milestone)', 'a new era', 'the time to act is now', 'must act now', "in today['’]s (?:fast-paced |digital |modern )?(?:world|age|landscape)", 'ever-(?:evolving|changing)', 'rapidly evolving'];
  const VAGUE = ['it is (?:widely|generally|commonly) (?:recognised|recognized|accepted|believed|acknowledged|agreed)', 'experts (?:agree|say|believe)', 'studies (?:show|suggest|have shown)', 'research (?:shows|suggests)', 'many (?:believe|argue|experts)', 'some (?:say|argue) that'];
  const WRAP = { 'i hope this helps[.!]?': '', 'let me know if[^.!?\\n]*[.!?]?': '', 'feel free to[^.!?\\n]*[.!?]?': '', "i(?:'d| would) be happy to[^.!?\\n]*[.!?]?": '', 'certainly!': '', 'of course!': '', 'great question[.!]?': '', "let['’]s (?:dive|delve) in[.!]?": '', "(?:here is|here['’]s) an? (?:summary|breakdown|overview|rundown)[^.:\\n]*[.:]?": null, 'as an ai[^.!?\\n]*[.!?]?': '' };
  const OPENERS = ['in conclusion,?', 'in summary,?', 'to sum up,?', 'to summarise,?', 'overall,', 'ultimately,', 'moreover,', 'furthermore,', 'additionally,'];
  const WHY = { 1: 'A shorter word says the same.', 2: 'This adds no meaning. Cut it, or say what you mean.', 3: 'Jargon or a foreign phrase. Say it in everyday English, unless it is a term your reader needs.', 4: 'A word that marks text as machine-written. Name the thing directly.',
    5: 'A figure of speech worn out by use. Say it plainly, or find a fresh image.', 8: 'A chatbot’s framing, not part of the writing.' };

  const tables = [];
  const add = (rule, src, opts, why) => tables.push({ rule, re: new RegExp('(?<![\\w-])(?:' + src + ')(?![\\w-])', 'gi'), opts, why });
  const addMap = (rule, map) => { for (const k in map) add(rule, k, map[k] == null ? [] : map[k].split('|')); };
  const addVerbs = (rule, map) => { for (const k in map) { const long = forms(k), short = map[k].split('|').map(forms); long.forEach((l, i) => add(rule, l, short.map(s => s[i]))); } };
  addVerbs(1, VERBS1); addMap(1, WORDS1); addMap(2, WORDS2); addMap(3, WORDS3); addVerbs(4, VERBS4); addMap(4, WORDS4);
  add(2, 'rather(?! than)', ['']);
  add(5, STALE.join('|'), []);
  add(6, INFLATE.join('|'), [], 'Says it matters without saying why. State the fact, or cut it.');
  add(6, VAGUE.join('|'), [], 'Who? Name the source, or cut the claim.');
  addMap(8, WRAP);
  add(7, 'not (?:just|only|merely|simply)\\b[^.;!?\\n]{1,80}?\\bbut(?: also)?', [], '“Not just X, but Y” is a stock flourish. Say Y.');
  add(7, "(?:it|this|that)(?:['’]s| is) not (?:about )?[^.,;!?\\n]{1,60}[,;] ?(?:it|this|that)(?:['’]s| is)", [], 'A staged contrast. Say what it is.');
  const TRAIL = /, (?:highlighting|underscoring|emphasising|emphasizing|reflecting|showcasing|demonstrating|ensuring|underlining|signalling|cementing|solidifying|paving|marking|reinforcing|illustrating|symbolising|fostering|enabling|allowing|creating|leading to|resulting in|contributing to|making it)\b[^.!?\n]*/gi;
  const CONTRAST = /, not [^.,;!?\n]{1,40}(?=[.!?])/gi, TRIAD = /\b[\w-]+, [\w-]+,? (?:and|or) [\w-]+\b/g, RATHER = /\brather than\b/gi, DASH = / ?— ?| -- | – /g;
  const NOTUN = /\bnot (un(?!til|less|der|i|to\b)\w{3,}|in(?:significant|considerable|frequent|frequently|substantial)|im(?:possible|probable)|dissimilar)\b/gi;
  const PART = 'known|given|taken|made|done|seen|shown|held|written|found|built|sent|paid|kept|left|told|said|sold|bought|brought|thought|set|put|drawn|driven|chosen|broken|spoken|begun|run|won|lost|met|led|read|borne|grown|thrown|withdrawn|understood|undertaken';
  const NOTPASSIVE = /^(?:tired|interested|concerned|pleased|worried|excited|married|related|limited|advanced|supposed|based|located|needed|indeed|complicated|experienced|qualified|dedicated|committed|sophisticated|detailed|red|bed|hundred|naked|sacred|wicked|rugged)$/i;
  const PASSIVE = new RegExp('\\b(?:am|is|are|was|were|be|been|being)\\s+(?:\\w+ly\\s+)?(\\w{2,}ed|' + PART + ')\\b( by\\b)?', 'gi');
  const SUBS = /\b(?:which|that|who|whom|whose|because|although|though|while|whereas|unless|whether|if|when|where|since|until)\b/gi;
  const ABBR = /\b(?:e\.g|i\.e|etc|vs|Mr|Mrs|Ms|Dr|Prof|No|St|cf|viz|approx|Inc|Ltd|Co)\./g;
  const count = (s, re) => (s.match(re) || []).length, words = s => count(s, /\S+/g);
  const blank = s => s.replace(/[^\n]/g, ' ');

  // The same text with everything that is not the writer's prose blanked out, offsets unchanged
  const mask = u => u.replace(/^[ \t]*(?:#{1,6}\s|>|\||<!-{2}).*$/gm, blank).replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/gm, blank)
    .replace(/`[^`\n]*`|\[\[[^\]\n]*\]\]|!?\[(?=[^\]\n]*\]\()|\]\([^)\n]*\)|https?:\/\/\S+|<[^>\n]+>|"[^"\n]{1,400}"|“[^”\n]{1,400}”/g, blank);
  // Sentences of masked text as [a, b] pairs, trimmed
  function sentences(m) {
    const s = m.replace(ABBR, x => x.slice(0, -1) + '·'), out = [], re = /[.!?]+["'”’)\]]*(?=\s+["'“‘(\[]?[A-Z0-9]|\s*$)|\n\s*\n/g; let from = 0, x;
    const push = (a, b) => { while (a < b && /\s/.test(s[a])) a++; while (b > a && /\s/.test(s[b - 1])) b--; if (b > a) out.push([a, b]); };
    while ((x = re.exec(s))) { push(from, x.index + x[0].length); from = re.lastIndex; }
    push(from, s.length); return out;
  }

  // One unit (a paragraph, or one list item) -> findings with offsets inside the unit
  function lintUnit(u, own) {
    const m = mask(u), out = [], hit = (a, b, rule, why, opts = [], k) => out.push({ a, b, rule, why, opts, k });
    for (const t of own ? [...tables, own] : tables) for (const x of m.matchAll(t.re)) hit(x.index, x.index + x[0].length, t.rule, t.why || WHY[t.rule], t.opts);
    for (const o of OPENERS) for (const x of m.matchAll(new RegExp('(?<=^|[.!?]\\s+|\\n)' + o + '(?![\\w-])', 'gi'))) hit(x.index, x.index + x[0].length, 8, 'A stock opener. Start with the point.', ['']);
    for (const x of m.matchAll(TRAIL)) hit(x.index, x.index + x[0].length, 7, 'A trailing “-ing” clause that tells the reader what to think. Cut it, or give it its own sentence with a fact in it.', ['']);
    for (const x of m.matchAll(CONTRAST)) hit(x.index, x.index + x[0].length, 7, '“X, not Y” used for effect. Keep it only if someone thought Y.', ['']);
    [...m.matchAll(RATHER)].slice(1).forEach(x => hit(x.index, x.index + x[0].length, 7, '“Rather than” again in one paragraph.'));
    [...m.matchAll(TRIAD)].slice(1).forEach(x => hit(x.index, x.index + x[0].length, 7, 'Another list of three in the same paragraph. Does each item earn its place?'));
    for (const x of m.matchAll(NOTUN)) { const w = x[1], pos = w.replace(/^(?:un|in|im|dis)/, ''); hit(x.index, x.index + x[0].length, 10, 'A double negative. Say it in the positive.', [pos]); }
    for (const x of m.matchAll(PASSIVE)) if (!NOTPASSIVE.test(x[1]) && !(/^used$/i.test(x[1]) && /^ to\b/.test(m.slice(x.index + x[0].length)))) hit(x.index, x.index + x[0].length - (x[2] || '').length, 9, x[2] ? 'Passive, and the actor is named. Turn it round so the actor does the verb.' : 'Passive. If you know who did it, say so.');
    const dashes = [...m.matchAll(DASH)]; if (dashes.length > 1) for (const x of dashes) hit(x.index, x.index + x[0].length, 14, 'Several dashes in one paragraph. A comma, a semicolon or a new sentence is plainer.', [', ', '; ']);
    const ss = sentences(m), len = ss.map(([a, b]) => words(m.slice(a, b)));
    ss.forEach(([a, b], i) => {
      const s = m.slice(a, b), n = len[i], deep = /\([^()]*\(/.test(s) || /\((?:[^()\s]+\s+){12,}[^()]*\)/.test(s);
      if (deep || (n >= 20 && count(s, SUBS) >= 4 && count(s, /,/g) >= 3)) hit(a, b, 12, `Clauses inside clauses${n > LONG ? `, in ${n} words` : ''}. Give each idea its own sentence.`);
      else if (n > LONG) hit(a, b, 11, `${n} words. Split it, or cut what it does not need.`);
    });
    const first = i => { const x = /[\w'’-]+/.exec(m.slice(ss[i][0], ss[i][1])); return x ? [ss[i][0] + x.index, ss[i][0] + x.index + x[0].length] : ss[i]; };
    const total = words(m);
    if (total > PARA && ss.length > 1 && !/^\s*(?:[-*+]|\d+[.)])\s/.test(u)) { // break at the sentence start nearest the middle
      let best = 1; for (let i = 1; i < ss.length; i++) if (Math.abs(ss[i][0] - m.length / 2) < Math.abs(ss[best][0] - m.length / 2)) best = i;
      hit(...first(best), 13, `A paragraph of ${total} words. One topic to a paragraph: this is about the middle.`, ['\n\n'], u.slice(0, 80));
    }
    for (let i = 0; i + 2 < ss.length; i++) { // three sentences in a row opening with the same word
      const w = [0, 1, 2].map(j => u.slice(...first(i + j)).toLowerCase());
      if (w[0] === w[1] && w[1] === w[2] && !/^(?:the|a|an)$/.test(w[0]) && !(i && u.slice(...first(i - 1)).toLowerCase() === w[0])) hit(...first(i + 1), 14, `Sentences in a row that open with “${u.slice(...first(i))}”. Vary the openings.`, [], u.slice(ss[i][0], ss[i][0] + 80));
    }
    for (let i = 0, j; i < ss.length; i = j) { // four or more sentences of nearly the same length
      let lo = len[i], hi = len[i]; for (j = i + 1; j < ss.length && Math.max(hi, len[j]) - Math.min(lo, len[j]) <= 2; j++) { lo = Math.min(lo, len[j]); hi = Math.max(hi, len[j]); }
      if (j - i >= 4 && lo >= 6) hit(...first(i), 14, `${j - i} sentences in a row of ${lo} to ${hi} words. Vary the length.`, [], u.slice(ss[i][0], ss[i][0] + 80));
    }
    // A phrase finding swallows the word findings inside it; sentence findings (11, 12) sit under everything
    const small = out.filter(f => f.rule !== 11 && f.rule !== 12).sort((x, y) => (y.b - y.a) - (x.b - x.a) || x.rule - y.rule), kept = [];
    for (const f of small) if (!kept.some(g => g.a <= f.a && f.b <= g.b)) kept.push(f);
    return [...out.filter(f => f.rule === 11 || f.rule === 12), ...kept];
  }

  // The text as units: [start, end] of each paragraph outside code fences; a list is one unit per item
  function units(text) {
    const out = []; let pos = 0, from = -1, code = false;
    const close = end => { if (from >= 0) out.push([from, end]); from = -1; };
    for (const l of text.split('\n')) {
      const fence = /^\s*```/.test(l), item = /^\s*(?:[-*+]|\d+[.)])\s/.test(l);
      if (fence || code || !l.trim()) close(pos - 1); else { if (item) close(pos - 1); if (from < 0) from = pos; }
      if (fence) code = !code;
      pos += l.length + 1;
    }
    close(text.length); return out;
  }
  let memo = new Map(), memoOwn = '';
  function find(text, ownWords = []) {
    const list = ownWords.map(w => String(w).trim()).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), key = list.join('|');
    if (key !== memoOwn || memo.size > 3000) { memo = new Map(); memoOwn = key; }
    const own = key ? { rule: 3, re: new RegExp('(?<![\\w-])(?:' + key + ')(?![\\w-])', 'gi'), opts: [], why: 'On your own list of words to avoid.' } : null;
    const out = [], us = units(text);
    for (const [a, b] of us) { const u = text.slice(a, b); if (!memo.has(u)) memo.set(u, lintUnit(u, own)); for (const f of memo.get(u)) out.push({ ...f, a: f.a + a, b: f.b + a }); }
    // Three or more list items in a row that lead with bold
    for (let i = 0, j; i < us.length; i = j) {
      const lead = n => /^\s*(?:[-*+]|\d+[.)])\s+\*\*[^*\n]+\*\*/.exec(text.slice(...us[n]));
      for (j = i; j < us.length && lead(j); j++);
      if (j - i >= 3) for (let n = i; n < j; n++) { const x = lead(n), s = x[0].indexOf('**'), a = us[n][0] + s, b = us[n][0] + x[0].length; out.push({ a, b, rule: 14, why: 'Every item leads with bold. It reads as a template; let the sentence carry the weight.', opts: [text.slice(a + 2, b - 2)] }); }
      if (j === i) j++;
    }
    return out.map(f => ({ ...f, k: f.rule + '|' + (f.k || text.slice(f.a, f.b)).toLowerCase() })).sort((x, y) => x.a - y.a || y.b - x.b);
  }

  // What a Claude rewrite of a finding replaces: its sentence, or its whole paragraph for rules 13 and 14
  function scope(text, f) {
    const u = units(text).find(([a, b]) => f.a >= a && f.a < b) || [f.a, f.b];
    if (f.rule === 13 || f.rule === 14) return u;
    const ss = sentences(mask(text.slice(u[0], u[1]))).map(([a, b]) => [a + u[0], b + u[0]]), in1 = ss.filter(([a, b]) => a < f.b && b > f.a);
    return in1.length ? [Math.min(f.a, in1[0][0]), Math.max(f.b, in1[in1.length - 1][1])] : [f.a, f.b];
  }

  // Put one of a finding's options into the text -> [new text, caret]
  function apply(text, f, opt) {
    let a = f.a, b = f.b, pre = text.slice(0, a), old = text.slice(a, b), post = text.slice(b);
    if (f.rule === 13) { pre = pre.replace(/\s+$/, ''); return [pre + '\n\n' + old + post, pre.length + 2]; }
    const cap = /^[A-Z]/.test(old) && !/^[A-Z]{2}/.test(old), up = s => s.replace(/[a-z]/i, c => c.toUpperCase());
    if (opt) return [pre + (cap ? up(opt) : opt) + post, a + opt.length];
    // A cut takes one neighbouring space with it, and hands its capital to the next word at the start of a sentence
    const start = !pre.trim() || /[.!?]\s*$/.test(pre) || /\n\s*$/.test(pre);
    if (start) post = post.replace(/^,?[ \t]+/, ''); else if (/^,/.test(old) || /^[.,;:!?)]/.test(post)) pre = pre.replace(/[ \t]+$/, ''); else if (/^[ \t]/.test(post)) post = post.slice(1);
    if (cap && start) post = up(post.slice(0, 1)) + post.slice(1);
    return [pre + post, pre.length];
  }
  return { RULES, find, scope, apply };
})();
function owBoot(H) { with (H) {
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
owInit(); window.orwellPaint = orwellPaint;
} }

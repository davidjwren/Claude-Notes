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
if (typeof module !== 'undefined') module.exports = OW;

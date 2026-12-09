// node orwell/rules.test.js
const OW = require('./rules.js'), assert = require('assert');
const rules = t => OW.find(t).map(f => f.rule), got = (t, rule) => OW.find(t).filter(f => f.rule === rule).map(f => t.slice(f.a, f.b));
const fix = (t, rule, opt = 0) => { const f = OW.find(t).find(f => f.rule === rule); return OW.apply(t, f, f.opts[opt])[0]; };
let n = 0; const eq = (a, b) => { assert.deepStrictEqual(a, b); n++; };

eq(rules('The cat sat on the mat.'), []);
// 1 to 4: words
eq(fix('We utilised the tool.', 1), 'We used the tool.');
eq(fix('Utilising it helps.', 1), 'Using it helps.');
eq(fix('He left prior to the vote.', 1), 'He left before the vote.');
eq(fix('We went in order to see it.', 2), 'We went to see it.');
eq(fix('It is very good.', 2), 'It is good.');
eq(fix('Basically, we lost.', 2), 'We lost.');
eq(fix('It is important to note that the rate rose.', 2), 'The rate rose.');
eq(got('I would rather go than stay, rather than wait.', 2), ['rather']);
eq(fix('This applies, inter alia, to banks.', 3), 'This applies, among other things, to banks.');
eq(got('We must leverage our robust tapestry.', 4), ['leverage', 'robust', 'tapestry']);
eq(fix('She delved into it.', 4), 'She looked into it.');
eq(OW.find('Avoid the widget here.', ['widget']).map(f => f.rule), [3]);
// 5 to 8: figures and effect
eq(got('At the end of the day it is the tip of the iceberg.', 5), ['At the end of the day', 'tip of the iceberg']);
eq(got('It plays a crucial role, and studies show it works.', 6), ['plays a crucial role', 'studies show']);
eq(got('It is not just fast but also cheap.', 7), ['not just fast but also']);
eq(fix('The rate rose, highlighting the need for care.', 7), 'The rate rose.');
eq(got('It is a tool, not a toy.', 7), [', not a toy']);
eq(got('Use A rather than B. Use C rather than D.', 7), ['rather than']);
eq(fix('In conclusion, the plan works.', 8), 'The plan works.');
eq(got('I hope this helps!', 8), ['I hope this helps!']);
// 9 to 12: sentences
eq(got('The report was written by the team.', 9), ['was written']);
eq(got('She was tired. He is used to it. It was used by all.', 9), ['was used']);
eq(fix('It is not uncommon.', 10), 'It is common.');
eq(rules('Do it, but not until Monday.'), []);
const long = 'The committee met on the first Monday of the month to go through each of the forty proposals sent in by members over the summer and to pick the five it would fund next year.';
eq(got(long, 11), [long]);
const nested = 'The rule, which applies when a fund that holds assets which are listed sells them, because the law says so, although few know it, is hard to follow.';
eq(got(nested, 12), [nested]); eq(got(nested, 11), []);
// 13 and 14: paragraphs and rhythm
const para = Array.from({ length: 16 }, (_, i) => `Sentence number ${i} has exactly ten words in it, you see.`).join(' ');
eq(got(para, 13).length, 1); eq(fix(para, 13).split('\n\n').length, 2);
eq(got('We ran the test today. We saw it fail twice. We fixed the bug. Then it passed.', 14), ['We']);
eq(got('One two three four five six. One two three four five seven. Two two three four five six. Six two three four five six.', 14).length, 1);
eq(fix('It was late — far too late — to go.', 14), 'It was late, far too late — to go.');
eq(got('- **One**: a\n- **Two**: b\n- **Three**: c', 14), ['**One**', '**Two**', '**Three**']);
// Not prose: code, headings, quotations, links
eq(rules('```\nutilise very robust\n```\n\n# Utilise this\n\n> very robust\n\nSee `utilise` and [[Robust notes]] and "very good" and [text](https://x.y/utilise).'), []);
// Offsets are into the whole text; scope is the sentence
const t = 'First one. We utilise it here. Last one.', f = OW.find('Intro.\n\n' + t)[0];
eq(('Intro.\n\n' + t).slice(f.a, f.b), 'utilise'); eq(('Intro.\n\n' + t).slice(...OW.scope('Intro.\n\n' + t, f)), 'We utilise it here.');
eq(OW.find(t)[0].k, '1|utilise');
console.log(n + ' checks pass');

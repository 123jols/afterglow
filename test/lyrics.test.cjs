const test = require('node:test'), assert = require('node:assert'), { parse, format, find } = require('../js/lyrics.js');
test('plain, repeated and offset lines', () => {
  assert.deepEqual(parse('[ar:X]\n[00:12.50]One\n[00:01.00][01:00.00]Two\nno time\n[00:20.00]'), [{ time: 1, text: 'Two' }, { time: 12.5, text: 'One' }, { time: 20, text: '' }, { time: 60, text: 'Two' }]);
  assert.equal(parse('[offset:+500]\n[00:10.00]A')[0].time, 9.5); assert.deepEqual(parse('just words'), []);
});
test('words in enhanced files', () => {
  const [line] = parse('[00:10.00]<00:10.00>Hold <00:10.50>on <00:11.00>'); assert.equal(line.text, 'Hold on'); assert.deepEqual(line.words, [{ time: 10, text: 'Hold ' }, { time: 10.5, text: 'on' }]); assert.equal(line.end, 11);
  assert.deepEqual(parse(format([line])), [line]);
});
test('position', () => {
  const lines = parse('[00:01.00]A\n[00:10.00]<00:10.00>Hold <00:10.50>on <00:11.00>'); assert.equal(find(lines, .5).line, -1); assert.deepEqual(find(lines, 3), { line: 0, word: -1, part: 0 });
  const now = find(lines, 10.75); assert.equal(now.line, 1); assert.equal(now.word, 1); assert.ok(Math.abs(now.part - .5) < .01); assert.equal(find([], 4).line, -1);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialsOf, leagueMarkSvg, markUrl, isMarkUrl } from '../src/lib/leagueMark.ts';

test('the monogram skips filler words and takes two initials at most', () => {
  assert.equal(initialsOf('The Gridiron Gazette League'), 'GG');
  assert.equal(initialsOf('Sunday Funday FFL'), 'SF');
  assert.equal(initialsOf('Wolfpack'), 'W');
  assert.equal(initialsOf('League of Legends of the Gridiron'), 'LG');
  assert.equal(initialsOf('The League'), 'TL'); // all filler: the words as they are
  assert.equal(initialsOf('Café Société'), 'CS');
  assert.equal(initialsOf('!!!'), 'L');
});

test('the same name makes the same mark, a different one a different mark', () => {
  assert.equal(leagueMarkSvg('Feline Musk'), leagueMarkSvg('Feline Musk'));
  assert.notEqual(leagueMarkSvg('Feline Musk'), leagueMarkSvg('Trash Pandas'));
  assert.equal(markUrl('Feline Musk'), markUrl(' Feline Musk '));
  assert.notEqual(markUrl('Feline Musk'), markUrl('Feline Musk II'));
  assert.ok(isMarkUrl(markUrl('x')));
});

test('a name cannot break out of the SVG', () => {
  const svg = leagueMarkSvg('"><script>alert(1)</script>');
  assert.doesNotMatch(svg, /<script/);
  assert.match(svg, /^<svg [^>]*>[\s\S]*<\/svg>$/);
});

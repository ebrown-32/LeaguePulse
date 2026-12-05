import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPath, sitePages, titleOf } from '../src/lib/ai/siteMap.ts';

const all = { archive: true, rankings: true };
const bare = { archive: false, rankings: false };

test('real pages pass, normalised', () => {
  assert.equal(checkPath('/standings', all), '/standings');
  assert.equal(checkPath('/standings/', all), '/standings');
  assert.equal(checkPath('/', all), '/');
  assert.equal(checkPath('/team/123456789', all), '/team/123456789');
  assert.equal(checkPath('/dna/abc_1', all), '/dna/abc_1');
  assert.equal(checkPath('/edge?tab=waivers', all), '/edge?tab=waivers');
  assert.equal(checkPath('/edge?p=4046', all), '/edge?tab=players&p=4046');
  assert.equal(checkPath('/edge?tab=nope&utm=x', all), '/edge');
});

test('anything off the site or made up is refused', () => {
  for (const bad of ['https://evil.example', '//evil.example/x', 'javascript:alert(1)', '/admin', '/api/chat', '/team/../admin', '/nowhere', '', '/standings?x=1#y'.repeat(30)]) {
    assert.equal(checkPath(bad, all), null, bad);
  }
});

test('pages a site does not have are refused', () => {
  assert.equal(checkPath('/dna', bare), null);
  assert.equal(checkPath('/dna/abc', bare), null);
  assert.equal(checkPath('/rankings', bare), null);
  assert.ok(!sitePages(bare).some(p => p.path === '/franchises'));
  assert.equal(checkPath('/franchises', all), '/franchises');
});

test('titles for the chip', () => {
  assert.equal(titleOf('/standings', all), 'Standings');
  assert.equal(titleOf('/team/1', all), 'Team page');
  assert.equal(titleOf('/edge?tab=players&p=1', all), 'Player research');
});

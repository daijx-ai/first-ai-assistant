import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';

const html = readFileSync('index.html', 'utf8');
const code = html.split('<script>')[1].split('</script>')[0];
const temp = mkdtempSync(join(tmpdir(),'cards-'));
try {
  const entry = join(temp, 'app.js');
  writeFileSync(entry, code);
  execFileSync(process.execPath, ['--check', entry]);
  execFileSync(process.env.TSC || 'tsc', ['--strict','false','--noEmit','--checkJs','--allowJs','--skipLibCheck','--target','ES2022',entry], {stdio:'inherit'});
} finally {
  rmSync(temp, {recursive:true,force:true});
}

assert.match(html, /connect-src 'none'/);
assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org\/2000\/svg)|localStorage|sessionStorage|sendBeacon|XMLHttpRequest|<form\b/);
const functions = code.slice(code.indexOf('function line('),code.indexOf('async function updateImage('));
const {wrap,minutes,produce,cardBlocks,planCard,prompt,types} = runInNewContext(
  code.slice(code.indexOf('const types='),code.indexOf('let demo=')) + functions +
  '\n({wrap,minutes,produce,cardBlocks,planCard,prompt,types})'
);
const ctx = {measureText(s) {
  const width = Array.from(s).length * 70;
  return {width,actualBoundingBoxRight:width};
}};
for (const [i,t] of types.entries()) {
  const v = t.example || ['任务','格式','材料','待定'];
  const sample = cardBlocks(i,v);
  const {lines, height} = planCard(ctx,sample);
  assert.ok(lines.every(l=>l.y>338 && l.y+82<height));
  assert.ok(lines.length >= 3);
  assert.doesNotMatch(JSON.stringify(sample),/复制给 AI|填入最新内容|下次沿用/);
  const next = prompt(i,[v[0],v[1],'旧时间','旧地点'],true);
  assert.ok(next.includes(v[0]) && next.includes(v[1]));
  assert.doesNotMatch(next,/旧时间|旧地点/);
}
const moved=cardBlocks(0,['去看展','谁一起？','周日','']);
assert.match(JSON.stringify(moved),/周日.*待定.*谁一起/);
assert.doesNotMatch(JSON.stringify(moved),/周六/);
for (const n of [3,15,31,600]) {
  const v=['吉他','回听',String(n),'和弦'];
  const times=cardBlocks(1,v).slice(1).map(r=>r[2].split(' – ').map(Number));
  assert.equal(times[0][0],0);
  assert.equal(times[2][1],n);
  assert.equal(times[0][1],times[1][0]);
  assert.equal(times[1][1],times[2][0]);
  assert.ok(times.every(([a,b])=>b>a));
  const durations=Array.from(produce(1,v)[1].matchAll(/(\d+) 分钟/g),m=>Number(m[1]));
  assert.equal(durations.reduce((a,b)=>a+b),n);
}
for(const v of ['0','2','601','1e2']) assert.ok(!minutes(v));
const long='阅读笔记，'.repeat(20)+'完';
assert.equal(wrap(ctx,long,1020).join(''),long);
assert.throws(()=>planCard(ctx,[['text',long.repeat(16)]]),{name:'RangeError'});
console.log('Type checks, layout, time changes and template reuse passed.');

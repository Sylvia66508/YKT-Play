import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { build, parseCourse } from '../setup.mjs';

const site = 'https://example.yuketang.cn';
const base = site + '/pro/lms/demo_1/12345/';
const graph = site + '/ai-workspace/lms-graph/12345/';
const url = base + 'unfinished';

test('拒绝非雨课堂域名、非 HTTPS、非课程路径和注入字符', () => {
  for (const link of [
    url.replace('https:', 'http:'), url.replace('.cn/', '.cn.example.org/'),
    url.replace('example.', 'not'), url.replace('demo_1', 'code%22'),
    url.replace('example.', 'test@example.'), url.replace('12345', 'abc'),
    base + 'video/1', site + '/login', ''
  ]) assert.throws(() => parseCourse(link));
});

test('构建只绑定一个站点和班级，不复制链接中的附加参数', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ykt-play-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  build(url + '/?extra=DO_NOT_COPY#DO_NOT_COPY', dir);
  const read = file => readFileSync(join(dir, file), 'utf8');
  const manifest = JSON.parse(read('manifest.json'));
  assert.deepEqual(manifest.host_permissions, [site+'/*']);
  assert.deepEqual(manifest.optional_host_permissions, ['https://api.deepseek.com/*']);
  assert.deepEqual(manifest.content_scripts[0].matches, [base+'video/*',graph+'video/*']);
  for (const file of readdirSync(dir)) {
    if (file.endsWith('.png')) continue;
    const content = read(file);
    assert.doesNotMatch(content, /DO_NOT_COPY|__YKT_HOST__|__COURSE_CODE__|__CLASSROOM_ID__/);
    if (file.endsWith('.js')) assert.doesNotThrow(() => new Function(content));
  }
  const env = { URL };
  runInNewContext(read('course.js'), env);
  assert.equal(env.videoKey(graph+'video/2?test=1'), base+'video/2');
  assert.equal(env.videoKey(graph.replace('12345', '2')+'video/2'), '');
  assert.equal(env.videoKey(base+'homework/2'), '');
  assert.equal(env.uniqueVideos([{url:base+'video/2'},{url:graph+'video/2'}]).length, 1);
});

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
  assert.ok(!manifest.permissions.includes('activeTab'));
  for (const file of readdirSync(dir)) {
    if (file.endsWith('.png')) continue;
    const content = read(file);
    assert.doesNotMatch(content, /DO_NOT_COPY|__YKT_HOST__|__COURSE_CODE__|__CLASSROOM_ID__/);
    if (file.endsWith('.js')) assert.doesNotThrow(() => new Function(content));
  }
  const env = { URL };
  const ctx = runInNewContext(read('course.js') + '\ncourseFrom(FIXED_LIST)', env);
  assert.equal(env.courseFrom(url.replace('12345','777')), null);
  assert.equal(ctx.videoKey(graph+'video/2?test=1'), base+'video/2');
  assert.equal(ctx.videoKey(graph.replace('12345', '2')+'video/2'), '');
  assert.equal(ctx.videoKey(base+'homework/2'), '');
  assert.equal(ctx.uniqueVideos([{url:base+'video/2'},{url:graph+'video/2'}]).length, 1);
});

test('通用版能直接加载，不预授权任何学校，也不包含固定课程', () => {
  const src = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const manifest = JSON.parse(src('manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.permissions.includes('activeTab'));
  assert.deepEqual(manifest.host_permissions ?? [], []);
  assert.deepEqual(manifest.optional_host_permissions, ['https://*.yuketang.cn/*', 'https://api.deepseek.com/*']);
  assert.equal(runInNewContext(src('course.js') + '\nFIXED_LIST', { URL }), '');
  for (const html of [manifest.action.default_popup, 'study.html']) {
    for (const [,file] of src(html).matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) {
      assert.ok(src(file).length);
      if (file.endsWith('.js')) assert.doesNotThrow(() => new Function(src(file)));
    }
  }
  assert.doesNotThrow(() => new Function(src(manifest.background.service_worker)));
  assert.doesNotThrow(() => new Function(src('player.js')));
});

test('不同学校和班级的队列相互独立，课程地址不保存额外参数', () => {
  const ctx = { URL };
  runInNewContext(readFileSync(new URL('../src/course.js', import.meta.url),'utf8'),ctx);
  const a = ctx.courseFrom(url + '/?session=private#x');
  const b = ctx.courseFrom(url.replace('example.', 'other.').replace('12345', '888'));
  assert.equal(a.LIST,url);
  assert.equal(a.videoKey(graph+'video/2'),base+'video/2');
  assert.equal(b.videoKey(graph+'video/2'),'');
  assert.equal(a.videoKey(b.COURSE+'video/2'),'');
  assert.equal(ctx.courseFrom(base+'video/99').LIST, url);
  for (const bad of [url.replace('https:', 'http:'), url.replace('.cn/', '.cn.evil.com/'),
    url.replace('example.', 'user@example.'), url.replace('.cn/', '.cn:7000/'),
    url.replace('demo_1','bad%22'), base+'homework/3',site+'/login']) {
    assert.equal(ctx.courseFrom(bad), null);
  }
});

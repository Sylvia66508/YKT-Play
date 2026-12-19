import { readFileSync, writeFileSync, mkdirSync, lstatSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');

export function parseCourse(input) {
  let url;
  try { url = new URL(input.trim()); } catch { throw new Error('请粘贴完整的雨课堂「未完成」链接。'); }
  const match = url.pathname.match(/^\/pro\/lms\/([A-Za-z0-9_-]+)\/([0-9]+)\/unfinished\/?$/);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/^(?:[a-z0-9-]+\.)*yuketang\.cn$/i.test(url.hostname) || !match) {
    throw new Error('只支持 https://学校域名.yuketang.cn/pro/lms/课程代码/班级编号/unfinished 格式的链接。');
  }
  // Neither query parameters nor fragments belong in a build.
  return { host: url.hostname, code: match[1], classroom: match[2] };
}

export function build(input, destination = join(root, 'dist')) {
  const { host, code, classroom } = parseCourse(input);
  const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
  const origin = 'https://' + host;
  const course = origin + '/pro/lms/' + code + '/' + classroom + '/';
  manifest.host_permissions = [origin + '/*'];
  manifest.optional_host_permissions = ['https://api.deepseek.com/*'];
  manifest.permissions = manifest.permissions.filter(p => p !== 'activeTab');
  mkdirSync(destination, { recursive: true });
  if (lstatSync(destination).isSymbolicLink()) throw new Error('请使用普通 dist 目录。');
  function write(name, data) {
    const path = join(destination, name);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error('输出目录包含链接或特殊文件。');
    writeFileSync(path, data);
  }
  const files = ['16.png', '48.png', '128.png', 'auto.js', 'course.js', 'player.js',
    'popup.css', 'popup.html', 'popup.js', 'practice.js', 'scan.js', 'study.css',
    'study.html', 'study.js', 'worker.js'];
  for (const name of files) {
    const path = join(src, name);
    if (name.endsWith('.png')) {
      write(name, readFileSync(path));
    } else {
      let data = readFileSync(path, 'utf8');
      if (name === 'course.js') data = data.replace('const FIXED_LIST = "";',
        'const FIXED_LIST = ' + JSON.stringify(course + 'unfinished') + ';');
      write(name, data);
    }
  }
  write('manifest.json', JSON.stringify(manifest, null, 2) + '\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const input = await rl.question('粘贴雨课堂「未完成」页链接，然后按回车\n> ');
    build(input);
    console.log('已生成 dist 文件夹。在 Chrome 的扩展程序页加载此文件夹即可。请勿上传 dist。');
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    rl.close();
  }
}

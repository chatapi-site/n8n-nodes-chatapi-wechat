import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

copyFile(
  path.join(srcDir, 'credentials', 'ChatApiWechatApi.credentials.js'),
  path.join(distDir, 'credentials', 'ChatApiWechatApi.credentials.js'),
);

for (const nodeName of ['ChatApiWechat', 'ChatApiWechatTrigger']) {
  copyFile(
    path.join(srcDir, 'nodes', nodeName, `${nodeName}.node.js`),
    path.join(distDir, 'nodes', nodeName, `${nodeName}.node.js`),
  );
  copyFile(
    path.join(srcDir, 'nodes', nodeName, `${nodeName}.node.json`),
    path.join(distDir, 'nodes', nodeName, `${nodeName}.node.json`),
  );
  copyFile(
    path.join(srcDir, 'assets', 'chatapi.svg'),
    path.join(distDir, 'nodes', nodeName, 'chatapi.svg'),
  );
}

console.log('[build] dist/ built cleanly');

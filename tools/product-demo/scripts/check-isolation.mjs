import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../../..');
const demoRoot = path.join(root, 'tools/product-demo/src');
const violations = [];

function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(target);
    return /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name) ? [target] : [];
  });
}

for (const app of ['apps/web/src', 'apps/admin/src']) {
  for (const file of walk(path.join(root, app))) {
    const source = fs.readFileSync(file, 'utf8');
    if (source.includes('tools/product-demo') || source.includes('@ai-live/product-demo')) violations.push(`${file} 引用了产品样例`);
  }
}

for (const file of walk(demoRoot)) {
  const source = fs.readFileSync(file, 'utf8');
  if (/from\s+['"](?:apps|services)\//.test(source) || /from\s+['"]@ai-live\/api-client/.test(source)) violations.push(`${file} 引用了正式应用、服务或 API Client`);
  if (/\bfetch\s*\(|\baxios\s*\(/.test(source)) violations.push(`${file} 直接发起了请求，产品样例应使用模拟数据`);
}

if (violations.length) throw new Error(`产品样例隔离检查失败：\n- ${violations.join('\n- ')}`);
console.log('✓ 正式应用无样例引用，样例无正式服务依赖或直接请求');

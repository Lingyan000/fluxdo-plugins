import assert from 'node:assert/strict';
import { readFile, realpath, mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import {pathToFileURL} from 'node:url';
import { iconsDigest, validatePackage } from './catalog.mjs';
import { projectFile, projectIcons } from './icons.mjs';

const [input, output, ...options] = process.argv.slice(2);
assert.ok(input && output, '用法 node tools/package.mjs <插件目录> <输出.fluxplugin>');
const signing={};
for(let i=0;i<options.length;i+=2){assert.ok(['--key','--previous-key'].includes(options[i]) && options[i+1], '签名参数无效');signing[options[i]==='--key'?'key':'previousKey']=options[i+1];}
const root = await realpath(input);
const manifest = JSON.parse(await readFile(resolve(root, 'plugin.json'), 'utf8'));
const files = {};
for (const key of ['ui', 'script']) {
  const resource = manifest[key];
  assert.ok(typeof resource === 'string' && !/[:?#\\]/.test(resource));
  const target = await projectFile(root, resource);
  // 统一源码文本换行，确保同一提交在各平台生成相同签名与摘要。
  files[resource] = (await readFile(target, 'utf8')).replaceAll('\r\n', '\n');
}
const tools=process.env.FLUXDO_PLUGIN_TOOLS;
const {signBundle}=await import(tools?pathToFileURL(resolve(tools,'packages/cli/dist/signing.mjs')).href:'@fluxdo/plugin-cli/signing');
const icons = await projectIcons(root, manifest, files[manifest.ui]);
const bundle = Object.keys(icons).length
  ? {manifest: {...manifest, iconsSha256: iconsDigest(icons)}, files, icons}
  : {manifest, files};
const bytes = Buffer.from(JSON.stringify(await signBundle(bundle,signing)));
const sha256 = createHash('sha256').update(bytes).digest('hex');
validatePackage(bytes, { id: manifest.id, version: manifest.version, apiVersion: manifest.apiVersion, requiredFeatures: manifest.requiredFeatures, sha256 });
await mkdir(dirname(resolve(output)), { recursive: true });
await writeFile(output, bytes);
console.log(JSON.stringify({ id: manifest.id, version: manifest.version, apiVersion: manifest.apiVersion, requiredFeatures: manifest.requiredFeatures, sha256, file: output }, null, 2));

import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir, realpath, writeFile} from 'node:fs/promises';
import {isAbsolute, relative, resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

export async function projectFile(root, name) {
  const file = await realpath(resolve(root, name));
  const path = relative(root, file);
  assert.ok(path && !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep), '资源必须位于插件目录内');
  return file;
}

async function optional(read) {
  try { return await read(); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

// 市场源码也分发编译过的 JS、RFW 和 SVG。只在输入相同时复用随源码保存的图标。
export async function projectIcons(root, manifest, ui, {refresh = false, check = false} = {}) {
  const config = await optional(async () => JSON.parse(await readFile(await projectFile(root, 'fluxdo.config.json'), 'utf8')));
  const configIcons = config?.icons ?? [];
  assert.ok(Array.isArray(configIcons), '图标声明须为数组');
  const svgFiles = await optional(async () => readdir(await projectFile(root, 'icons'))) ?? [];
  const local = [];
  for (const name of svgFiles.filter(name => name.endsWith('.svg')).sort()) {
    const svg = await readFile(await projectFile(root, 'icons/' + name), 'utf8');
    local.push([name, svg.replaceAll('\r\n', '\n')]);
  }
  const source = [manifest.icon, (manifest.pages ?? []).flatMap(p => p.navigation ? [p.navigation.icon ?? manifest.icon] : []),
    ui.replaceAll('\r\n', '\n'), configIcons, local];
  const sourceSha256 = createHash('sha256').update(JSON.stringify(source)).digest('hex');
  const name = 'icons.json';
  const previous = await optional(async () => JSON.parse(await readFile(await projectFile(root, name), 'utf8')));
  if (!refresh && previous && previous.sourceSha256 === sourceSha256) return previous.icons;

  const tools = process.env.FLUXDO_PLUGIN_TOOLS;
  const module = tools ? pathToFileURL(resolve(tools, 'packages/cli/dist/icons.mjs')).href : '@fluxdo/plugin-cli/icons';
  let resolveProjectIcons;
  try { ({resolveProjectIcons} = await import(module)); }
  catch (error) {
    if (error.code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED' && error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    throw new Error('生成图标需要带图标编译器的 CLI。可将 FLUXDO_PLUGIN_TOOLS 指向已构建的插件工具仓。', {cause: error});
  }
  const icons = await resolveProjectIcons({manifest, ui, configIcons, resolveProjectFile: path => projectFile(root, path)});
  const generated = {sourceSha256, icons};
  if (check) assert.deepEqual(previous, generated, '请执行 node tools/icons.mjs 更新 ' + root);
  else if (refresh) await writeFile(resolve(root, name), JSON.stringify(generated, null, 2) + '\n');
  return icons;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const directory = fileURLToPath(new URL('../plugins/', import.meta.url));
  for (const plugin of await readdir(directory, {withFileTypes: true})) {
    if (!plugin.isDirectory()) continue;
    const root = await realpath(resolve(directory, plugin.name));
    const manifest = JSON.parse(await readFile(await projectFile(root, 'plugin.json'), 'utf8'));
    const ui = await readFile(await projectFile(root, manifest.ui), 'utf8');
    const icons = await projectIcons(root, manifest, ui, {refresh: true, check: process.argv.includes('--check')});
    console.log(plugin.name + ' ' + Object.keys(icons).length);
  }
}

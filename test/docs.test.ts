import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * 文档与代码的漂移检查。
 *
 * 这些断言存在的理由:README 的配置表/命令表、CONTRIBUTING 里的 secret 名称、
 * 文档里提到的 `remotePulse.*` 键名,全都只是 package.json 和 workflow YAML 的
 * 一份副本。副本一旦过期就会把 agent 引到不存在的配置项上(这份测试写之前,
 * docs/设计方案.md 里还写着早已删除的 `remotePulse.statusBarMetric`、
 * `remotePulse.template`、`remotePulse.enableGpu`)。与其靠人记得同步,不如让
 * `npm test` 直接失败。
 */

const ROOT = path.resolve(__dirname, '..', '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

interface PackageJson {
  scripts: Record<string, string>;
  contributes: {
    commands: { command: string }[];
    configuration: { properties: Record<string, { default?: unknown }> };
  };
}

function readJson<T>(rel: string): T {
  return JSON.parse(read(rel)) as T;
}

const pkg = readJson<PackageJson>('package.json');
const settings: Record<string, { default?: unknown }> = pkg.contributes.configuration.properties;
const settingIds = new Set(Object.keys(settings));
const commandIds = new Set<string>(pkg.contributes.commands.map(c => c.command));

function markdownFiles(): string[] {
  const out: string[] = [];
  const docsDir = path.join(ROOT, 'docs');
  if (fs.existsSync(docsDir)) {
    for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) {
        out.push(path.join('docs', entry.name));
      }
    }
  }
  for (const f of ['README.md', 'README.zh-CN.md', 'CONTRIBUTING.md', 'CONTRIBUTING.zh-CN.md']) {
    if (fs.existsSync(path.join(ROOT, f))) {
      out.push(f);
    }
  }
  return out;
}

function section(markdown: string, heading: string): string {
  const start = markdown.indexOf(heading);
  assert.notEqual(start, -1, `missing section: ${heading}`);
  const rest = markdown.slice(start + heading.length);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
}

/** Rows of the configuration table: | `remotePulse.x` | `default` | description | */
function configRows(markdown: string, heading: string): Map<string, string> {
  const rows = new Map<string, string>();
  for (const line of section(markdown, heading).split('\n')) {
    const m = /^\|\s*`(remotePulse\.[\w.]+)`\s*\|\s*`([^`]+)`\s*\|/.exec(line);
    if (m) {
      rows.set(m[1], m[2]);
    }
  }
  return rows;
}

test('README 配置表与 package.json 的默认值一致', () => {
  const rows = configRows(read('README.md'), '## Configuration');

  // 表格的键必须都是真实配置项(防止写出 remotePulse.statusBarMetric 这种
  // 已删掉的旧名字),但允许只列出一部分:package.json 里已有完整、机器可读的
  // 清单,没必要再把同一份信息在 prose 里抄一遍。
  for (const id of rows.keys()) {
    assert.ok(settingIds.has(id), `README 配置表提到了不存在的配置项: ${id}`);
  }
  for (const [id, defaultCell] of rows) {
    const actual = settings[id].default;
    // 表格里的默认值写成 JSON 字面量(数字、布尔、数组),统一解析后比较,
    // 这样 `["cpu", "memory"]` 和 `["cpu","memory"]` 的空白差异不算漂移。
    assert.deepEqual(JSON.parse(defaultCell), actual, `${id} 的默认值在 README 与 package.json 中不一致`);
  }
});

test('README.zh-CN 配置表与 package.json 的默认值一致', () => {
  const rows = configRows(read('README.zh-CN.md'), '## 配置项');
  for (const id of rows.keys()) {
    assert.ok(settingIds.has(id), `中文 README 配置表提到了不存在的配置项: ${id}`);
  }
  for (const [id, defaultCell] of rows) {
    assert.deepEqual(JSON.parse(defaultCell), settings[id].default, `${id} 的默认值在中文 README 与 package.json 中不一致`);
  }
});

test('README 与 README.zh-CN 的命令表一致', () => {
  const ids = (rel: string, heading: string): string[] => {
    const body = section(read(rel), heading);
    return [...body.matchAll(/`(remotePulse\.\w+)`/g)].map(m => m[1]).sort();
  };
  const en = ids('README.md', '## Commands');
  const zh = ids('README.zh-CN.md', '## 命令');
  assert.deepEqual(en, [...commandIds].sort(), 'README 命令表必须与 package.json 的 contributes.commands 一致');
  assert.deepEqual(zh, en, '中文 README 命令表必须与英文版一致');
});

test('README 里出现的每个 remotePulse.* 都是真实存在的配置项或命令', () => {
  for (const file of markdownFiles()) {
    for (const m of read(file).matchAll(/`?(remotePulse\.[\w.]+)`?/g)) {
      const id = m[1];
      assert.ok(
        settingIds.has(id) || commandIds.has(id),
        `${file} 提到了不存在的 ${id}(既不是 contributes.configuration 的属性,也不是 contributes.commands)`,
      );
    }
  }
});

test('README 的 Development 命令都是 package.json 里真实存在的 script', () => {
  const scripts = new Set(Object.keys(pkg.scripts));
  for (const file of ['README.md', 'README.zh-CN.md']) {
    const dev = section(read(file), file === 'README.md' ? '## Development' : '## 开发');
    for (const m of dev.matchAll(/npm (?:run )?([\w:]+)/g)) {
      const name = m[1];
      if (name === 'install') {
        continue;
      }
      assert.ok(scripts.has(name), `${file} 的 Development 一节提到了不存在的 script: ${name}`);
    }
  }
});

function workflowFiles(): string[] {
  const dir = path.join(ROOT, '.github', 'workflows');
  return fs.readdirSync(dir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml')).sort();
}

test('CONTRIBUTING 覆盖了每个 workflow 文件', () => {
  const names = workflowFiles();
  for (const file of ['CONTRIBUTING.md', 'CONTRIBUTING.zh-CN.md']) {
    const body = read(file);
    for (const name of names) {
      assert.ok(body.includes(name), `${file} 没有提到 .github/workflows/${name};新增 workflow 时同步补一行`);
    }
  }
});

test('CONTRIBUTING 记录的仓库 secret 与 workflow 实际使用的 secret 一致', () => {
  // GITHUB_TOKEN 由平台注入,不需要手动配置。
  const builtin = new Set(['GITHUB_TOKEN']);
  const used = new Set<string>();
  for (const name of workflowFiles()) {
    const body = read(path.join('.github', 'workflows', name));
    for (const m of body.matchAll(/secrets\.([A-Z][A-Z0-9_]*)/g)) {
      if (!builtin.has(m[1])) {
        used.add(m[1]);
      }
    }
  }

  for (const file of ['CONTRIBUTING.md', 'CONTRIBUTING.zh-CN.md']) {
    const body = read(file);
    for (const secret of used) {
      assert.ok(body.includes(secret), `${file} 没有说明 workflow 使用的 ${secret};手动配置步骤已过期`);
    }
    // 反向:文档里以 _PAT / _TOKEN 结尾的 secret 名必须真的被某个 workflow 引用,
    // 否则就是删掉 secret 之后文档没跟着改。
    for (const m of body.matchAll(/`([A-Z][A-Z0-9_]*(?:_PAT|_TOKEN))`/g)) {
      if (builtin.has(m[1])) {
        continue;
      }
      assert.ok(used.has(m[1]), `${file} 记录了 workflow 已不再使用的 secret: ${m[1]}`);
    }
  }
});

test('所有 package.json 的 %key% 引用都有中英文翻译', () => {
  const refs = new Set([...read('package.json').matchAll(/"%([^"]+)%"/g)].map(m => m[1]));
  assert.ok(refs.size > 0, 'package.json 里找不到 %key% 引用,检查是否改了结构');
  for (const file of ['package.nls.json', 'package.nls.zh-cn.json']) {
    const dict = readJson<Record<string, string>>(file);
    for (const key of refs) {
      assert.ok(typeof dict[key] === 'string' && dict[key].length > 0, `${file} 缺少 ${key} 的翻译`);
    }
    const extra = Object.keys(dict).filter(key => !refs.has(key));
    assert.deepEqual(extra, [], `${file} 存在 package.json 已不再引用的 key: ${extra.join(', ')}`);
  }
});

/** enum 的取值集合必须与 TS 联合类型的成员集合完全一致(顺序不影响运行时:
 *  union 是无序集合,而 enum 的顺序只决定设置面板下拉框的排列)。 */
function assertSameMetrics(id: string, enumValues: string[], typeValues: string[]): void {
  const a = [...enumValues].sort();
  const b = [...typeValues].sort();
  assert.deepEqual(a, b, `${id} 的 enum 与对应 TS 联合类型的取值不一致`);
}

function enumTypeOf(typeName: string): string[] {
  const source = read(path.join('src', 'config.ts'));
  const m = new RegExp(`export type ${typeName}\\s*=\\s*([^;]+);`).exec(source);
  assert.ok(m, `src/config.ts 找不到 ${typeName} 的定义`);
  return [...m![1].matchAll(/'(\w+)'/g)].map(x => x[1]);
}

test('数组型配置的 enum 与 TS 联合类型的取值一致', () => {
  const linked = [
    ['remotePulse.statusBarMetrics', 'StatusBarMetric'],
    ['remotePulse.trendChartMetrics', 'TrendChartMetric'],
    ['remotePulse.trendPanelSections', 'TrendPanelSection'],
  ] as const;

  for (const [id, typeName] of linked) {
    const prop = settings[id] as unknown as {
      items?: { enum?: string[]; enumDescriptions?: string[] };
    };
    assert.ok(prop.items?.enum, `${id} 缺少 items.enum`);
    assertSameMetrics(id, prop.items.enum, enumTypeOf(typeName));
    if (prop.items.enumDescriptions) {
      assert.equal(prop.items.enumDescriptions.length, prop.items.enum.length, `${id} 的 enumDescriptions 数量与 enum 不一致`);
    }
  }
});

test('上述检查本身能拒绝不一致的 enum/联合类型(自测)', () => {
  assert.throws(
    () => assertSameMetrics('demo', ['cpu', 'memory', 'gpu'], ['cpu', 'memory', 'disk']),
    /取值不一致/,
    '新增指标只改了一侧时,检查必须失败',
  );
});


test('源码里的 l10n 文案在 zh 翻译包中都有对应条目', () => {
  // vscode.l10n.t 以英文源串为 key;漏一条 zh 翻译不会报错,只会静默回落英文,
  // 所以用检查代替"记得同步翻译"这条靠不住的口头约定。
  const bundle = readJson<Record<string, string>>(path.join('l10n', 'bundle.l10n.zh-cn.json'));
  const keys = new Set(Object.keys(bundle));
  const called = new Map<string, string>();

  const pattern = /\b(?:vscode\.l10n\.t|l10n\.t|(?<![\w.])t)\(\s*('(?:\\.|[^'\\])*')/g;
  const files = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true })
    .filter((f): f is string => typeof f === 'string' && f.endsWith('.ts'));
  for (const file of files) {
    const source = read(path.join('src', file));
    for (const m of source.matchAll(pattern)) {
      called.set(m[1].slice(1, -1).replace(/\\'/g, "'"), file);
    }
  }
  assert.ok(called.size > 0, 'src/ 里找不到 l10n.t 调用,检查是否重构了文案调用');

  for (const [text, file] of called) {
    assert.ok(keys.has(text), `l10n/bundle.l10n.zh-cn.json 缺少 "${text.slice(0, 60)}"(src/${file})`);
  }
  const orphans = [...keys].filter(k => !called.has(k));
  assert.deepEqual(orphans, [], `翻译包里存在源码已不再使用的 key: ${orphans.join(' | ').slice(0, 200)}`);
});

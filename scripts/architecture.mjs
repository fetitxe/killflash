import { readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { FIELDS } from '../src/domain/catalog.js';
import { AXES } from '../src/domain/options.js';
import { validateConfig, serializeConfig, toEditorConfig } from '../src/io/config.js';
import { references } from './reference.mjs';

// Browser and worker entry points compose the layers. No inner module
// (including a native or I/O adapter) may reach back into those entry points.
const allowed = {
  domain: [],
  application: ['domain'],
  kernel: ['domain', 'application'],
  analysis: ['domain', 'application'],
  io: ['domain', 'application'],
  ui: ['domain', 'application'],
  adapters: ['domain', 'application', 'kernel', 'analysis', 'io'],
  bootstrap: ['domain', 'application', 'kernel', 'analysis', 'io', 'ui', 'adapters'],
};
const layer = file => file.includes('/') && !file.startsWith('locales/') ? file.split('/')[0] : 'bootstrap';
const pure = new Set(['domain', 'application', 'analysis', 'kernel', 'io', 'ui']);
const globals = new Set(['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'indexedDB',
  'fetch', 'XMLHttpRequest', 'WebSocket', 'Worker', 'self', 'process', 'globalThis']);

export function checkLayers(root, options = {}) {
  const local = file => relative(root, file).split(sep).join('/');
  const files = readdirSync(root, { recursive: true }).filter(f => /\.[cm]?[jt]sx?$/.test(f));
  const graph = new Map(), errors = [];
  for (const name of files) {
    const path = resolve(root, name), file = local(path), from = layer(file);
    const ast = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
    const deps = new Set();
    graph.set(file, deps);
    if (!Object.hasOwn(allowed, from)) errors.push('Unknown layer ' + file);
    if (from === 'bootstrap' && ast.statements.length && ast.statements.every(ts.isExportDeclaration))
      errors.push('Forwarding module ' + file);
    function report(node, msg) {
      errors.push(file + ':' + (ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1) + ' ' + msg);
    }
    function link(node, literal) {
      if (!literal || !ts.isStringLiteralLike(literal)) {
        report(node, 'Unresolved dynamic dependency');
        return;
      }
      const spec = literal.text;
      const resolved = ts.resolveModuleName(spec, path, options, ts.sys).resolvedModule;
      const target = resolved ? local(resolved.resolvedFileName) : spec.startsWith('.') ? local(resolve(dirname(path), spec)) : null;
      if (!target || target.startsWith('../') || resolved?.isExternalLibraryImport) {
        if (pure.has(from)) report(node, 'External dependency ' + spec);
        return;
      }
      const to = layer(target);
      if (to !== from && !allowed[from]?.includes(to)) report(node, 'Forbidden dependency ' + target);
      if (/\.[cm]?[jt]sx?$/.test(target)) deps.add(target);
      else if (pure.has(from)) report(node, 'Non-code dependency ' + target);
    }
    function visit(node) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isJSDocImportTag(node)) {
        if (node.moduleSpecifier) link(node, node.moduleSpecifier);
      } else if (ts.isImportTypeNode(node)) link(node, node.argument.literal);
      else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          ts.isIdentifier(node.expression) && node.expression.text === 'require')) link(node, node.arguments[0]);
      else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'URL'
          && node.arguments?.[1]?.getText(ast) === 'import.meta.url') link(node, node.arguments[0]);
      else if (pure.has(from) && ts.isIdentifier(node) && globals.has(node.text)
          && !ts.isPropertyAccessExpression(node.parent) && !ts.isPropertySignature(node.parent)) report(node, 'Global ' + node.text);
      else if (pure.has(from) && ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)
          && globals.has(node.expression.text)) report(node, 'Global ' + node.expression.text);
      // forEachChild does not include JSDoc imports or inline import() types.
      for (const comment of node.jsDoc ?? []) visit(comment);
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
  const done = new Set(), path = [];
  function walk(file) {
    if (path.includes(file)) { errors.push('Cycle ' + [...path, file].join(' -> ')); return; }
    if (done.has(file)) return;
    if (!graph.has(file)) { errors.push('Missing dependency ' + file); return; }
    path.push(file);
    graph.get(file).forEach(walk);
    path.pop();
    done.add(file);
  }
  graph.forEach((_, file) => walk(file));
  return { errors, modules: graph.size };
}

function checkTypes(config) {
  const program = ts.createProgram(config.fileNames, config.options);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile('src/domain/contracts.ts');
  const get = (name, file = source) => {
    const symbol = checker.getExportsOfModule(checker.getSymbolAtLocation(file)).find(s => s.name === name);
    return checker.getDeclaredTypeOfSymbol(symbol);
  };
  const names = type => checker.getPropertiesOfType(type).map(s => s.name).sort();
  const fields = get('Fields'), errors = [];
  const quantities = new Map([
    ['mm', ['Length', 'Axial', 'Radial', 'Diameter'].map(name => get(name))],
    ['degrees', [get('Degrees')]], ['percent', [get('Percent')]],
    ['slots', [get('Count')]], ['ribs', [get('Count')]], ['starts', [get('Count')]],
  ]);
  const equal = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());
  if (!equal(names(fields), FIELDS.map(f => f.key))) errors.push('FieldId differs from FIELDS');
  if (!equal(names(get('Axes')), Object.keys(AXES))) errors.push('Axes differ from AXES');
  for (const f of FIELDS) {
    const symbol = fields.getProperty(f.key);
    if (!symbol) continue;
    const type = checker.getTypeOfSymbolAtLocation(symbol, source);
    if (f.options && (!type.isUnion() || !equal(type.types.map(t => t.value), f.options.map(([key]) => key))))
      errors.push('Options differ for ' + f.key);
    if (f.checkbox && !(type.flags & ts.TypeFlags.Boolean)) errors.push('Expected boolean for ' + f.key);
    const value = checker.getNonNullableType(type);
    if (f.numeric !== checker.isTypeAssignableTo(value, checker.getNumberType()))
      errors.push('Numeric input differs for ' + f.key);
    if (f.step && !quantities.get(f.unit)?.some(q => checker.isTypeAssignableTo(value, q)))
      errors.push('Unit differs for ' + f.key);
    if (f.numeric && f.options && f.unit !== 'segments') errors.push('Invalid resolution unit');
    if (f.nullable && !checker.isTypeAssignableTo(checker.getNullType(), type)) errors.push('Expected nullable ' + f.key);
  }
  // Compare the public wire shape with the actual serializer. Quantities are
  // branded numbers at compile time but cross the file boundary as numbers.
  const wire = get('FileV5', program.getSourceFile('src/application/ports.ts'));
  const fieldsAt = new Map();
  function mismatch(type, value, path) {
    if (type.isUnion()) {
      const failures = type.types.map(t => mismatch(t, value, path));
      return failures.includes(null) ? null : failures.sort((a, b) => b.length - a.length)[0];
    }
    if (type.isLiteral()) return type.value === value ? null : path;
    if (type.flags & ts.TypeFlags.BooleanLiteral) return String(value) === type.intrinsicName ? null : path;
    if (type.flags & ts.TypeFlags.Null) return value === null ? null : path;
    if (checker.isTypeAssignableTo(type, checker.getNumberType())) return Number.isFinite(value) ? null : path;
    if (!value || typeof value !== 'object') return path;
    if (!fieldsAt.has(type)) fieldsAt.set(type, new Map(checker.getPropertiesOfType(type).map(s =>
      [s.name, { optional: !!(s.flags & ts.SymbolFlags.Optional), type: checker.getTypeOfSymbolAtLocation(s, source) }])));
    const props = fieldsAt.get(type);
    for (const key of Object.keys(value)) if (!props.has(key)) return path + '.' + key;
    for (const [key, prop] of props) {
      if (prop.optional && !Object.hasOwn(value, key)) continue;
      const error = mismatch(prop.type, value[key], path + '.' + key);
      if (error) return error;
    }
    return null;
  }
  const cases = [...references()];
  for (const name of readdirSync('examples', { recursive: true }).filter(x => x.endsWith('.json'))) {
    cases.push({ id: name, config: toEditorConfig(JSON.parse(readFileSync('examples/' + name))).config });
  }
  for (const { id, config } of cases) {
    const json = serializeConfig(validateConfig(config).p);
    const error = mismatch(wire, json, 'FileV5');
    if (error) errors.push(id + ' differs at ' + error);
  }
  return { errors, cases: cases.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = ts.getParsedCommandLineOfConfigFile('tsconfig.json', {}, ts.sys);
  const { modules, errors } = checkLayers(resolve('src'), config.options);
  const contracts = checkTypes(config);
  errors.push(...contracts.errors);
  if (errors.length) throw Error(errors.join('\n'));
  console.log(modules, 'modules checked,', FIELDS.length, 'field contracts and', contracts.cases, 'v5 records matched');
}

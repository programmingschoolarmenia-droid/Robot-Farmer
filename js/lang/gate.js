// Checks a parsed program against what the player has unlocked, before it runs.
// Reports: locked language features (loops, if, …), locked game functions,
// unknown names (typos) and JavaScript features the game does not support.
import { GameError } from './errors.js';
import { walk, declaredNames, isReference } from './frontend-js.js';

// Syntax feature names used in research.json → grants.syntax
export const SYNTAX_FEATURES = ['loops', 'if', 'operators', 'variables', 'functions', 'lists', 'objects', 'import'];

const UNSUPPORTED = {
  ClassDeclaration: 'class',
  ClassExpression: 'class',
  ThisExpression: 'this',
  Super: 'super',
  TryStatement: 'try/catch',
  ThrowStatement: 'throw',
  LabeledStatement: 'label',
  WithStatement: 'with',
  DebuggerStatement: 'debugger',
  YieldExpression: 'yield',
  AwaitExpression: 'await',
  MetaProperty: 'import.meta',
  TaggedTemplateExpression: 'tagged template',
  ImportExpression: 'import()',
  ExportAllDeclaration: 'export *',
};

function featuresOf(node, parent, key) {
  switch (node.type) {
    case 'WhileStatement':
    case 'DoWhileStatement':
    case 'BreakStatement':
    case 'ContinueStatement':
      return ['loops'];
    // The first card teaches only while; a for loop counts with a variable, so it waits for Variables.
    case 'ForStatement':
      return ['loops', 'variables'];
    case 'ForOfStatement':
      return ['loops', 'variables', 'lists'];
    case 'ForInStatement':
      return ['loops', 'variables', 'objects'];
    case 'IfStatement':
    case 'ConditionalExpression':
    case 'SwitchStatement':
      return ['if'];
    case 'BinaryExpression':
      if (node.operator === 'in') return ['operators', 'objects'];
      return ['operators'];
    case 'LogicalExpression':
    case 'UpdateExpression':
    case 'SequenceExpression':
      return ['operators'];
    case 'UnaryExpression':
      if ((node.operator === '-' || node.operator === '+') && node.argument.type === 'Literal' && typeof node.argument.value === 'number') {
        return [];
      }
      if (node.operator === 'delete') return ['objects'];
      return ['operators'];
    case 'VariableDeclaration':
    case 'TemplateLiteral':
      return ['variables'];
    case 'AssignmentExpression':
      return node.operator === '=' ? ['variables'] : ['variables', 'operators'];
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
    case 'ReturnStatement':
      return ['functions'];
    case 'ArrayExpression':
    case 'ArrayPattern':
    case 'SpreadElement':
    case 'RestElement':
      return ['lists'];
    case 'MemberExpression':
      return node.computed ? ['lists'] : [];
    case 'ObjectExpression':
    case 'ObjectPattern':
    case 'NewExpression':
    case 'ChainExpression':
      return ['objects'];
    case 'ImportDeclaration':
    case 'ExportNamedDeclaration':
    case 'ExportDefaultDeclaration':
      return ['import'];
    default:
      return [];
  }
}

// Mistakes that are valid JavaScript, so nothing else tells the student: a function's name without ()
// (it does nothing, or as a condition it is always true) and = instead of == in a condition.
// isGameFunction(name) -> bool. Returns [{ code, params, node }].
export function lintProgram(ast, isGameFunction) {
  const declared = declaredNames(ast);
  const own = new Set();
  walk(ast, (n) => {
    if (n.type === 'FunctionDeclaration' && n.id) own.add(n.id.name);
  });
  const isFunction = (n) => n.type === 'Identifier' && (own.has(n.name) || (!declared.has(n.name) && isGameFunction(n.name)));
  const out = [];
  const condition = (test) => {
    if (test.type === 'UnaryExpression' && test.operator === '!') condition(test.argument);
    else if (test.type === 'LogicalExpression') [test.left, test.right].forEach(condition);
    else if (isFunction(test)) out.push({ code: 'fnAsCondition', params: { name: test.name }, node: test });
    else if (test.type === 'AssignmentExpression' && test.operator === '=') out.push({ code: 'assignInCondition', params: {}, node: test });
  };
  walk(ast, (n) => {
    if (n.type === 'ExpressionStatement' && isFunction(n.expression)) out.push({ code: 'fnNoCall', params: { name: n.expression.name }, node: n });
    if (n.test && n.type !== 'SwitchCase') condition(n.test);
  });
  return out;
}

// The tutorial's typing steps (js/ui/tutorial.js): does the code call `want` (a canonical command name) the way
// the lesson shows it, name + () + ;? If not, the likeliest slip on the last line with something on it, for a tip:
// 'semi' (no ;), 'parens' (no ()), 'shift' (9 or 0 typed for ( or ): Shift was missed), 'case' (Salto),
// 'latin' (Armenian, Cyrillic, … letters or punctuation mixed in), 'other' (another command, written right), 'look' (anything
// else); tip null while the start of the name is still being typed. canonical(name) -> canonical name or null;
// shown: the name the student is told to write.
export function commandLine(code, want, canonical, shown) {
  const text = code.replace(/\/\/.*$/gm, '');
  for (const m of text.matchAll(/([\p{L}_$][\p{L}\p{N}_$]*)\s*\(\s*\)\s*;/gu)) if (canonical(m[1]) === want) return { ok: true, tip: null };
  const line = text.split('\n').map((l) => l.trim()).filter(Boolean).pop();
  if (!line) return { ok: false, tip: null };
  const m = line.match(/^([\p{L}\p{N}_$]*)(.*)$/u);
  const name = m[1];
  const rest = m[2].replace(/\s+/g, '');
  const canon = name && canonical(name);
  const notLatin = /[^\x00-\x7F]/; // (a name in Armenian letters that the game knows, սալտո, was already right)
  const tip = (t) => ({ ok: false, tip: t });
  if (canon && canon !== want) return tip(/^\(\);?$/.test(rest) ? 'other' : 'look');
  if (canon === want) {
    if (/^\(\)[:,.]?$/.test(rest)) return tip('semi');
    if (/^[()90;]+$/.test(rest) && /[90]/.test(rest)) return tip('shift');
    if (notLatin.test(rest)) return tip('latin');
    return tip(rest.startsWith('(') ? 'look' : 'parens');
  }
  if (name && canonical(name.toLowerCase()) === want) return tip('case');
  const digits = name.match(/^(.+?)[90]+$/);
  if (digits && canonical(digits[1]) === want) return tip('shift');
  if (notLatin.test(line)) return tip('latin');
  if (!rest && shown && shown.startsWith(name)) return tip(null); // still typing the name
  return tip('look');
}

// ctx: {
//   isSyntaxUnlocked(feature) -> bool
//   globalStatus(name) -> 'unlocked' | 'locked' | 'unknown'
//   suggest(name) -> string[]
// }
// Returns an array of GameErrors (empty = OK). At most one error per feature/name.
export function checkProgram(ast, ctx) {
  const errors = [];
  const reported = new Set();
  const declared = declaredNames(ast);
  const report = (key, err) => {
    if (reported.has(key)) return;
    reported.add(key);
    errors.push(err);
  };

  walk(ast, (node, parent, key) => {
    const unsupported = UNSUPPORTED[node.type];
    if (unsupported) {
      report(`unsupported:${unsupported}`, new GameError('unsupported', { what: unsupported }, node));
      return;
    }
    if ((node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') && (node.async || node.generator)) {
      report('unsupported:async', new GameError('unsupported', { what: node.async ? 'async' : 'function*' }, node));
    }
    if (node.type === 'Literal' && node.regex) {
      report('unsupported:regex', new GameError('unsupported', { what: 'regex' }, node));
    }
    if (node.type === 'Literal' && typeof node.bigint === 'string') {
      report('unsupported:bigint', new GameError('unsupported', { what: 'BigInt' }, node));
    }
    if (node.type === 'Property' && (node.kind === 'get' || node.kind === 'set')) {
      report('unsupported:getset', new GameError('unsupported', { what: 'get/set' }, node));
    }
    if (node.type === 'BinaryExpression' && node.operator === 'instanceof') {
      report('unsupported:instanceof', new GameError('unsupported', { what: 'instanceof' }, node));
    }
    if (node.type === 'UnaryExpression' && node.operator === 'void') {
      report('unsupported:void', new GameError('unsupported', { what: 'void' }, node));
    }

    for (const f of featuresOf(node, parent, key)) {
      if (!ctx.isSyntaxUnlocked(f)) {
        report(`syntax:${f}`, new GameError('lockedSyntax', { feature: f }, node));
      }
    }

    if (node.type === 'Identifier' && isReference(node, parent, key)) {
      const name = node.name;
      if (declared.has(name)) return;
      if (parent && parent.type === 'AssignmentExpression' && key === 'left') {
        if (ctx.globalStatus(name) === 'unknown') {
          report(`assign:${name}`, new GameError('assignUndeclared', { name }, node));
          return;
        }
      }
      if (parent && parent.type === 'UpdateExpression' && ctx.globalStatus(name) === 'unknown') {
        report(`assign:${name}`, new GameError('assignUndeclared', { name }, node));
        return;
      }
      const status = ctx.globalStatus(name);
      if (status === 'locked') {
        const canonical = ctx.canonical ? ctx.canonical(name) : name;
        report(`fn:${name}`, new GameError('lockedFunction', { name, canonical }, node));
      } else if (status === 'unknown') {
        report(`name:${name}`, new GameError('notDefined', { name, suggestions: ctx.suggest(name) }, node));
      }
    }
  });

  errors.sort((a, b) => (a.loc && b.loc ? a.loc.line - b.loc.line || a.loc.column - b.loc.column : 0));
  return errors;
}

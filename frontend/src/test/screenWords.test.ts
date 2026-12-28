import ts from 'typescript';
import glossary from '../../../docs/glossary.md?raw';
import { describe, expect, it } from 'vitest';

// The words of the screen (#414): every run of kanji and katakana of the fixed
// strings of the screen is a word of docs/glossary.md. A word the glossary
// does not hold fails, and so does a word of its section of screen words that
// no string says, so the list never goes stale. Words come in only through the
// glossary, whose every change waits for the owner's OK (#411).

// Every source file, by its path from the root of the project ('/src/...').
const sources: Record<string, string> = import.meta.glob(['/src/**/*.ts', '/src/**/*.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The sections whose rows' first cells are words the screen may say. */
const headSections = ['## 音楽の語', '## このプロダクトの語', '## 画面の語', '## 文に使う平易な語'];
const screenSection = '## 画面の文に使う語';

type Row = { cells: string[]; line: string };

/** The rows of the tables of the glossary, by section, headers left out. */
function glossarySections(): Map<string, Row[]> {
  const out = new Map<string, Row[]>();
  const lines = glossary.split('\n');
  let section = '';
  lines.forEach((line, i) => {
    if (line.startsWith('## ')) {
      section = line;
      out.set(section, []);
      return;
    }
    const header = lines[i + 1]?.startsWith('| ---') ?? false;
    if (!line.startsWith('| ') || line.startsWith('| ---') || header) {
      return;
    }
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    out.get(section)?.push({ cells, line });
  });
  return out;
}

/** The words of a first cell: 「和音なし、まだ選んでいない」 holds two, and a note in （） is not one. */
function wordsOf(cell: string): string[] {
  return cell
    .split('、')
    .map((w) => w.replace(/（.*?）/g, '').trim())
    .filter((w) => w !== '' && w !== '—');
}

/** The module an import names: a static import or export, or a lazy import(). */
function moduleOf(node: ts.Node): string | undefined {
  if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
    return ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : undefined;
  }
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    const [arg] = node.arguments;
    return arg !== undefined && ts.isStringLiteral(arg) ? arg.text : undefined;
  }
  return undefined;
}

/** The source files the screen is built from: those main.tsx imports, statically or lazily, at any depth. */
function screenFiles(): string[] {
  const seen = new Set<string>();
  const find = (from: string, spec: string): string | undefined => {
    const base = spec.startsWith('@/')
      ? `/src/${spec.slice(2)}`
      : spec.startsWith('.')
        ? new URL(spec, `file://${from}`).pathname
        : undefined;
    if (base === undefined) return undefined;
    return [base, `${base}.ts`, `${base}.tsx`].find((f) => f in sources);
  };
  const visit = (file: string) => {
    if (seen.has(file) || file.endsWith('.gen.ts')) return;
    seen.add(file);
    const sf = ts.createSourceFile(file, sources[file] ?? '', ts.ScriptTarget.Latest, true);
    const follow = (node: ts.Node) => {
      const spec = moduleOf(node);
      const next = spec === undefined ? undefined : find(file, spec);
      if (next !== undefined) visit(next);
      ts.forEachChild(node, follow);
    };
    follow(sf);
  };
  expect(sources, 'the entry of the screen').toHaveProperty(['/src/main.tsx']);
  visit('/src/main.tsx');
  return [...seen];
}

/** The strings of a file: literals, the parts of templates, and the text of JSX. */
function stringsOf(file: string): string[] {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, sources[file] ?? '', ts.ScriptTarget.Latest, true, kind);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node) || ts.isJsxText(node)) {
      out.push(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

// A run of kanji and katakana; ー and 々 belong to the words they stand in.
const run = /[\p{Script=Han}\p{Script=Katakana}ー々]+/gu;

describe('the words of the screen', () => {
  const sections = glossarySections();
  const screenRows = sections.get(screenSection) ?? [];
  const screenWords = screenRows.map((r) => r.cells[0] ?? '');
  const words = [
    ...headSections.flatMap((s) =>
      (sections.get(s) ?? []).flatMap((r) => wordsOf(r.cells[0] ?? '')),
    ),
    ...screenWords,
  ].sort((a, b) => b.length - a.length);
  // A word of one character, 前 or 押, stands for a word with its kana (前の、押す), so it covers
  // only a run of its own: 試 and 聴 do not make 試聴, which needs a row of its own.
  const longWords = words.filter((w) => w.length > 1);
  const oneCharacter = new Set(words.filter((w) => w.length === 1));

  it('has a section of screen words, each of a known kind', () => {
    expect(screenRows.length).toBeGreaterThan(0);
    const kinds = ['定義の行', 'UI の語', '平易な語'];
    expect(screenRows.filter((r) => !kinds.includes(r.cells[1] ?? '')).map((r) => r.line)).toEqual(
      [],
    );
  });

  it('finds each word of a definition in the row it names', () => {
    const rows = new Map(
      headSections.flatMap((s) => (sections.get(s) ?? []).map((r) => [r.cells[0] ?? '', r.line])),
    );
    const missing = screenRows
      .map((r) => r.cells)
      .filter(
        ([word, kind, row]) =>
          kind === '定義の行' && !(rows.get(row ?? '') ?? '').includes(word ?? ''),
      )
      .map((cells) => cells.join(' | '));
    expect(missing).toEqual([]);
  });

  it('says only words of the glossary, and every screen word of it', () => {
    const used = new Set<string>();
    const left: string[] = [];
    for (const file of screenFiles()) {
      for (let s of stringsOf(file)) {
        for (const w of longWords) {
          if (s.includes(w)) {
            used.add(w);
            s = s.split(w).join(' ');
          }
        }
        for (const m of s.match(run) ?? []) {
          if (oneCharacter.has(m)) {
            used.add(m);
          } else {
            left.push(`${file}: ${m}`);
          }
        }
      }
    }
    expect(left, 'words in no list of the glossary').toEqual([]);
    expect(
      screenWords.filter((w) => !used.has(w)),
      `screen words no string says: take them out of ${screenSection}`,
    ).toEqual([]);
  });
});

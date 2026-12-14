/**
 * Reader for the data-only Lua modules of the League of Legends Wiki
 * (`return { ... }`). It parses literals and never evaluates code: anything
 * else (operators, calls, variables) is an error.
 */

export type LuaValue = string | number | boolean | null | LuaTable;
export interface LuaTable {
  [key: string]: LuaValue;
}

interface Token {
  readonly kind: 'string' | 'number' | 'name' | 'punct';
  readonly text: string;
  readonly at: number;
}

const TOKEN =
  /(--\[\[[\s\S]*?\]\]|--[^\n]*|\s+)|\[\[([\s\S]*?)\]\]|"((?:\\[\s\S]|[^"\\])*)"|'((?:\\[\s\S]|[^'\\])*)'|(-?\d+(?:\.\d+)?)|([A-Za-z_]\w*)|([{}[\]=,;])/y;

function tokenize(source: string, from: number): Token[] {
  const tokens: Token[] = [];
  const re = new RegExp(TOKEN);
  re.lastIndex = from;
  let depth = 0;
  while (re.lastIndex < source.length) {
    const at = re.lastIndex;
    const m = re.exec(source);
    if (m === null) throw new Error(`Unsupported Lua syntax at offset ${String(at)}`);
    const [, skip, long, dq, sq, num, name, punct] = m;
    if (skip !== undefined) continue;
    const quoted = dq ?? sq;
    if (long !== undefined) tokens.push({ kind: 'string', text: long, at });
    else if (quoted !== undefined)
      tokens.push({ kind: 'string', text: quoted.replace(/\\(.)/g, '$1'), at });
    else if (num !== undefined) tokens.push({ kind: 'number', text: num, at });
    else if (name !== undefined) tokens.push({ kind: 'name', text: name, at });
    else if (punct !== undefined) {
      tokens.push({ kind: 'punct', text: punct, at });
      if (punct === '{') depth += 1;
      // Stop at the end of the returned table: the page may carry trailing text.
      if (punct === '}' && --depth === 0) break;
    }
  }
  return tokens;
}

export function parseLuaModule(source: string): LuaTable {
  const start = /^return\s*\{/m.exec(source);
  if (start === null) throw new Error('No `return {` table in the Lua module');
  const tokens = tokenize(source, start.index + 'return'.length);
  let i = 0;

  const peek = (): Token => {
    const token = tokens[i];
    if (token === undefined) throw new Error('Unexpected end of the Lua table');
    return token;
  };
  const next = (): Token => {
    const token = peek();
    i += 1;
    return token;
  };
  const is = (text: string): boolean => peek().kind === 'punct' && peek().text === text;
  const expect = (text: string): void => {
    const token = next();
    if (token.text !== text)
      throw new Error(`Expected "${text}" at offset ${String(token.at)}, got "${token.text}"`);
  };

  const value = (): LuaValue => {
    const token = next();
    if (token.kind === 'string') return token.text;
    if (token.kind === 'number') return Number(token.text);
    if (token.text === 'true') return true;
    if (token.text === 'false') return false;
    if (token.text === 'nil') return null;
    if (token.text !== '{') {
      throw new Error(`Unsupported value "${token.text}" at offset ${String(token.at)}`);
    }
    const table: LuaTable = {};
    let position = 0;
    while (!is('}')) {
      if (is('[')) {
        next();
        const key = String(value());
        expect(']');
        expect('=');
        table[key] = value();
      } else if (peek().kind === 'name' && tokens[i + 1]?.text === '=') {
        const key = next().text;
        next();
        table[key] = value();
      } else {
        position += 1;
        table[String(position)] = value();
      }
      if (is(',') || is(';')) next();
    }
    next();
    return table;
  };

  const root = value();
  if (root === null || typeof root !== 'object') throw new Error('The module is not a table');
  return root;
}

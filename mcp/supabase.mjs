/**
 * MCP local do Supabase — um único arquivo.
 *
 * Ferramentas:
 *   - run_sql          executa SQL no projeto (Management API)
 *   - apply_sql_file   roda um .sql deste repositório (ex.: supabase/apresentacoes.sql)
 *   - list_tables      lista tabelas do schema public
 *   - list_auth_users  lista usuários (Auth Admin / service role)
 *
 * Credenciais (em .env.local ou no env do Cursor):
 *   VITE_SUPABASE_URL ou SUPABASE_URL
 *   SUPABASE_ACCESS_TOKEN   (Account > Access Tokens) — obrigatório para SQL
 *   SUPABASE_SERVICE_ROLE_KEY (Project Settings > API) — para listar usuários
 *
 * Registro: .cursor/mcp.json
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  const text = readFileSync(path, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(resolve(ROOT, '.env.local'));
loadEnvFile(resolve(ROOT, '.env'));

function supabaseUrl() {
  return (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
}

function projectRef() {
  const url = supabaseUrl();
  const match = url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co$/i);
  if (!match) {
    throw new Error(
      'SUPABASE_URL / VITE_SUPABASE_URL inválida. Esperado https://<ref>.supabase.co',
    );
  }
  return match[1];
}

function accessToken() {
  const token = process.env.SUPABASE_ACCESS_TOKEN || '';
  if (!token) {
    throw new Error(
      'Falta SUPABASE_ACCESS_TOKEN. Crie em https://supabase.com/dashboard/account/tokens e coloque no .env.local',
    );
  }
  return token;
}

function serviceRoleKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!key) {
    throw new Error(
      'Falta SUPABASE_SERVICE_ROLE_KEY (Project Settings > API). Necessária para list_auth_users.',
    );
  }
  return key;
}

async function runSql(query) {
  const ref = projectRef();
  const response = await fetch(
    `https://api.supabase.com/v1/projects/${ref}/database/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    },
  );

  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!response.ok) {
    const detail =
      typeof body === 'object' && body !== null
        ? JSON.stringify(body)
        : String(body || response.statusText);
    throw new Error(`SQL falhou (${response.status}): ${detail}`);
  }

  return body;
}

function resolveProjectPath(relativePath) {
  const cleaned = relativePath.replace(/^[/\\]+/, '');
  const absolute = isAbsolute(cleaned) ? cleaned : resolve(ROOT, cleaned);
  const normalizedRoot = resolve(ROOT);
  if (!absolute.startsWith(normalizedRoot)) {
    throw new Error('Caminho fora do projeto não é permitido.');
  }
  return absolute;
}

/** Quebra scripts com vários statements sem cortar dentro de $$ ... $$. */
function splitSqlStatements(sql) {
  const statements = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let dollarTag = null;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (dollarTag) {
      if (sql.startsWith(dollarTag, i)) {
        current += dollarTag;
        i += dollarTag.length - 1;
        dollarTag = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (!inSingle && !inDouble && ch === '$') {
      const match = sql.slice(i).match(/^\$[A-Za-z0-9_]*\$/);
      if (match) {
        dollarTag = match[0];
        current += dollarTag;
        i += dollarTag.length - 1;
        continue;
      }
    }

    if (!inDouble && ch === "'" && !inSingle) {
      inSingle = true;
      current += ch;
      continue;
    }
    if (inSingle) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += next;
        i += 1;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }

    if (!inSingle && ch === '"' && !inDouble) {
      inDouble = true;
      current += ch;
      continue;
    }
    if (inDouble) {
      current += ch;
      if (ch === '"') inDouble = false;
      continue;
    }

    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') {
        current += sql[i];
        i += 1;
      }
      if (i < sql.length) current += '\n';
      continue;
    }

    if (ch === '/' && next === '*') {
      current += '/*';
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) {
        current += sql[i];
        i += 1;
      }
      current += '*/';
      i += 1;
      continue;
    }

    if (ch === ';') {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

function textResult(payload) {
  return {
    content: [
      {
        type: 'text',
        text: typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorResult(error) {
  return {
    isError: true,
    content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
  };
}

const server = new Server(
  { name: 'supabase-oficina', version: '1.0.0' },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'run_sql',
      description:
        'Executa SQL no banco Postgres do projeto Supabase (DDL/DML/SELECT). Use para migrações e diagnósticos.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'SQL a executar' },
        },
        required: ['query'],
      },
    },
    {
      name: 'apply_sql_file',
      description:
        'Lê um arquivo .sql deste repositório e executa statement a statement (ex.: supabase/apresentacoes.sql).',
      inputSchema: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Caminho relativo ao projeto, ex.: supabase/apresentacoes.sql',
          },
        },
        required: ['path'],
      },
    },
    {
      name: 'list_tables',
      description: 'Lista tabelas e views do schema public.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'list_auth_users',
      description: 'Lista usuários do Auth (e-mail e datas). Precisa de SUPABASE_SERVICE_ROLE_KEY.',
      inputSchema: {
        type: 'object',
        properties: {
          page: { type: 'number', description: 'Página (1-based). Padrão: 1' },
          perPage: { type: 'number', description: 'Itens por página. Padrão: 50' },
        },
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    if (name === 'run_sql') {
      const query = String(args?.query ?? '').trim();
      if (!query) throw new Error('Informe o SQL em "query".');
      const result = await runSql(query);
      return textResult(result);
    }

    if (name === 'apply_sql_file') {
      const relative = String(args?.path ?? '').trim();
      if (!relative) throw new Error('Informe "path" (ex.: supabase/apresentacoes.sql).');
      const absolute = resolveProjectPath(relative);
      if (!existsSync(absolute)) throw new Error(`Arquivo não encontrado: ${relative}`);
      const sql = readFileSync(absolute, 'utf8');
      const statements = splitSqlStatements(sql).filter((statement) => {
        const withoutComments = statement
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/--.*$/gm, '')
          .trim();
        return withoutComments.length > 0;
      });

      const results = [];
      for (const [index, statement] of statements.entries()) {
        try {
          const result = await runSql(statement);
          results.push({ index: index + 1, ok: true, preview: statement.slice(0, 120), result });
        } catch (error) {
          results.push({
            index: index + 1,
            ok: false,
            preview: statement.slice(0, 120),
            error: error instanceof Error ? error.message : String(error),
          });
          return textResult({
            file: relative,
            stoppedAt: index + 1,
            total: statements.length,
            results,
          });
        }
      }

      return textResult({
        file: relative,
        applied: statements.length,
        results,
      });
    }

    if (name === 'list_tables') {
      const result = await runSql(`
        select table_schema, table_name, table_type
        from information_schema.tables
        where table_schema = 'public'
        order by table_name
      `);
      return textResult(result);
    }

    if (name === 'list_auth_users') {
      const page = Math.max(Number(args?.page) || 1, 1);
      const perPage = Math.min(Math.max(Number(args?.perPage) || 50, 1), 200);
      const url = `${supabaseUrl()}/auth/v1/admin/users?page=${page}&per_page=${perPage}`;
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${serviceRoleKey()}`,
          apikey: serviceRoleKey(),
        },
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(`Auth Admin falhou (${response.status}): ${JSON.stringify(body)}`);
      }
      const users = (body.users || body || []).map((user) => ({
        id: user.id,
        email: user.email,
        email_confirmed_at: user.email_confirmed_at,
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at,
      }));
      return textResult({ page, perPage, users });
    }

    throw new Error(`Ferramenta desconhecida: ${name}`);
  } catch (error) {
    return errorResult(error);
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);

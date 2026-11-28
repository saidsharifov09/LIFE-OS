// Функция life-os, часть ИИ: если сервис убрал модель — берётся следующая; модели «с рассуждением» думают коротко.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handle } from '../../supabase/functions/life-os/index';

const sent: { model: string; reasoning_effort?: string; max_tokens: number }[] = [];
let gone = new Set<string>();
const env: Record<string, string> = {};

beforeEach(() => {
  sent.length = 0;
  gone = new Set();
  for (const k of Object.keys(env)) delete env[k];
  Object.assign(env, { SUPABASE_URL: 'https://p.supabase.co', GROQ_API_KEY: 'g' });
  vi.stubGlobal('Deno', { env: { get: (k: string) => env[k] } });
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    if (input.endsWith('/auth/v1/user')) return Response.json({ id: 'a' });
    const body = JSON.parse(String(init.body));
    sent.push(body);
    if (gone.has(body.model)) return new Response(`{"error":{"message":"The model \`${body.model}\` does not exist","code":"model_not_found"}}`, { status: 404 });
    return Response.json({ choices: [{ message: { content: '{"steps":[{"action":"addNote","args":{"title":"ok"}}]}' } }] });
  });
});

const ask = async () => {
  const r = await handle(new Request('https://p.supabase.co/functions/v1/life-os', { method: 'POST', headers: { Authorization: 'Bearer u', apikey: 'pk' }, body: JSON.stringify({ action: 'ai', text: 'идея', today: '2026-11-29' }) }));
  return { status: r.status, body: await r.json() };
};

describe('ИИ: выбор модели', () => {
  it('по умолчанию — gpt-oss с коротким рассуждением', async () => {
    const r = await ask();
    expect(r.status).toBe(200);
    expect(sent[0]).toMatchObject({ model: 'openai/gpt-oss-120b', reasoning_effort: 'low', max_tokens: 2500 });
  });

  it('убранная модель из секрета → следующая по умолчанию', async () => {
    env.GROQ_MODEL = 'llama-3.3-70b-versatile';
    gone = new Set(['llama-3.3-70b-versatile', 'openai/gpt-oss-120b']);
    const r = await ask();
    expect(r.status).toBe(200);
    expect(sent.map((s) => s.model)).toEqual(['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  });
});

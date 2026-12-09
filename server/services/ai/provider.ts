import type { Database } from '../../db/connection.ts';
import { decryptSecret } from '../../utils/crypto.ts';

export type ResolvedAiProvider =
  | { kind: 'gemini'; apiKey: string; model: string }
  | { kind: 'openai'; apiKey: string; model: string }
  | { kind: 'local_adaptive' };

export async function resolveAiProvider(db: Database, userId: string): Promise<ResolvedAiProvider> {
  const settings = await db
    .prepare('SELECT ai_provider FROM user_settings WHERE user_id = ?')
    .get(userId) as { ai_provider: string } | undefined;

  const secrets = await db
    .prepare('SELECT gemini_api_key_enc, openai_api_key_enc FROM user_secrets WHERE user_id = ?')
    .get(userId) as { gemini_api_key_enc?: string; openai_api_key_enc?: string } | undefined;

  const geminiKey = decryptSecret(secrets?.gemini_api_key_enc) || process.env.GEMINI_API_KEY || '';
  const openaiKey = decryptSecret(secrets?.openai_api_key_enc) || process.env.OPENAI_API_KEY || '';
  const pref = settings?.ai_provider || 'auto';

  if (pref === 'local_adaptive') return { kind: 'local_adaptive' };
  if (pref === 'gemini') {
    if (!geminiKey) throw new Error('Gemini provider is selected, but no GEMINI_API_KEY is configured on the server or in Settings.');
    return { kind: 'gemini', apiKey: geminiKey, model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' };
  }
  if (pref === 'openai') {
    if (!openaiKey) throw new Error('OpenAI provider is selected, but no OPENAI_API_KEY is configured on the server or in Settings.');
    return { kind: 'openai', apiKey: openaiKey, model: process.env.OPENAI_MODEL || 'gpt-4o-mini' };
  }

  // auto
  if (geminiKey) return { kind: 'gemini', apiKey: geminiKey, model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' };
  if (openaiKey) return { kind: 'openai', apiKey: openaiKey, model: process.env.OPENAI_MODEL || 'gpt-4o-mini' };
  return { kind: 'local_adaptive' };
}

export async function resolveYouTubeKey(db: Database, userId: string): Promise<string | null> {
  const secrets = await db
    .prepare('SELECT youtube_api_key_enc FROM user_secrets WHERE user_id = ?')
    .get(userId) as { youtube_api_key_enc?: string } | undefined;
  return decryptSecret(secrets?.youtube_api_key_enc) || process.env.YOUTUBE_API_KEY || null;
}

export async function callExternalLlm(
  provider: Exclude<ResolvedAiProvider, { kind: 'local_adaptive' }>,
  params: { systemPrompt: string; userPrompt: string; jsonMode?: boolean },
): Promise<string> {
  if (provider.kind === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      provider.model,
    )}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;

    const body: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: params.systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
      generationConfig: {
        temperature: 0.4,
        ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini API returned an empty response.');
    return text;
  }

  // OpenAI
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      temperature: 0.4,
      ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI API returned an empty response.');
  return text;
}

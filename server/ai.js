// "🎓 Ask the boss" in the game: the page sends the conversation, the server asks Claude and streams the answer back
// as plain text. Key from ANTHROPIC_API_KEY; model from AI_MODEL (default claude-opus-5-5, low effort: it is a chat).
import Anthropic from '@anthropic-ai/sdk';

export const AI_MODEL = process.env.AI_MODEL || 'claude-opus-5-5';
export const AI_DAILY = +process.env.AI_DAILY_LIMIT || 30;   // questions per player per day
const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
export const aiOn = () => hasKey();

let client = null;
const getClient = () => (client ||= new Anthropic({ maxRetries: 2, timeout: 55_000 }));

/** messages from the page: only user/assistant text, at most 12 turns, 6000 characters each */
export function cleanMessages(list) {
  if (!Array.isArray(list)) return null;
  const out = list.slice(-12)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: m.role, content: m.content.slice(0, 6000) }));
  while (out.length && out[0].role !== 'user') out.shift();
  if (!out.length || out[out.length - 1].role !== 'user') return null;
  return out;
}

/** stream the answer: onText(chunk) for each piece of text; resolves with the whole text */
export async function ask(messages, onText) {
  const params = {
    model: AI_MODEL,
    max_tokens: 4000,
    output_config: { effort: 'low' },
    messages,
  };
  // Opus 5.5 / Sonnet 5.5 / Fable: if the model declines, let the API answer with another model instead of stopping
  const fb = /opus-5|sonnet-5-5|fable-5/.test(AI_MODEL);
  const stream = fb
    ? getClient().beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    : getClient().messages.stream(params);
  let text = '';
  for await (const ev of stream) {
    if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') { text += ev.delta.text; onText(ev.delta.text); }
  }
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal' && !text) { const t = 'Sorry, I can’t answer that one.'; onText(t); text = t; }
  return text;
}

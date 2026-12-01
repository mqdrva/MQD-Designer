import { knowledge, fallbackAnswer } from '../lib/mqd-help-guide.js';

function extractText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) return data.output_text.trim();
  const parts = [];
  for (const item of data?.output || []) {
    for (const content of item?.content || []) {
      if ((content?.type === 'output_text' || content?.type === 'text') && content?.text) parts.push(content.text);
    }
  }
  return parts.join('\n').trim();
}

export function createHelpHandler({ env = process.env, request = fetch } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const reply = (message, context, history) => res.status(200).json({ answer: fallbackAnswer(message, context, history), fallback: true });
    let message = '', context = {}, safeHistory = [];
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      message = String(body.message || '').trim().slice(0, 1200);
      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
      context = body.context && typeof body.context === 'object' ? body.context : {};
      if (!message) return res.status(400).json({ error: 'Please enter a question.' });

      safeHistory = history
        .filter(x => x && ['user', 'assistant'].includes(x.role) && typeof x.content === 'string')
        .map(x => ({ role: x.role, content: x.content.slice(0, 1000) }));

      const model = env.MQD_HELP_MODEL;
      const openai = {
        service: 'OpenAI', token: env.OPENAI_API_KEY, url: 'https://api.openai.com/v1/responses',
        model: model?.includes('/') && !model.startsWith('openai/') ? 'gpt-5.6-luna' : model?.replace(/^openai\//, '') || 'gpt-5.6-luna'
      };
      const gateway = {
        service: 'AI Gateway', token: env.AI_GATEWAY_API_KEY || env.VERCEL_OIDC_TOKEN,
        url: 'https://ai-gateway.vercel.sh/v1/responses', model: model || 'openai/gpt-5.6-luna'
      };
      // An explicit Gateway key keeps its priority. Automatic Vercel identity
      // should not displace the project's configured OpenAI connection.
      const providers = (env.AI_GATEWAY_API_KEY ? [gateway, openai] : [openai, gateway]).filter(provider => provider.token);
      if (!providers.length) return reply(message, context, safeHistory);

      const input = [
        ...safeHistory,
        {
          role: 'user',
          content: `Current website context: page=${String(context.page || '/').slice(0,100)}, product=${String(context.product || '').slice(0,120)}, zone=${String(context.zone || '').slice(0,80)}, mobile=${!!context.mobile}.\n\nCustomer question: ${message}`
        }
      ];

      for (const provider of providers) {
        try {
          const response = await request(provider.url, {
            method: 'POST',
            signal: AbortSignal.timeout(9000),
            headers: { Authorization: `Bearer ${provider.token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: provider.model,
              instructions: knowledge,
              input,
              max_output_tokens: 350,
              store: false
            })
          });
          if (!response.ok) {
            console.warn('MQD Help provider unavailable', provider.service, response.status);
            continue;
          }
          const answer = extractText(await response.json());
          if (answer) return res.status(200).json({ answer });
        } catch (error) {
          console.warn('MQD Help provider request failed', provider.service, error?.name || 'Error');
        }
      }
      return reply(message, context, safeHistory);
    } catch (error) {
      console.error('MQD help error', error);
      return reply(message, context, safeHistory);
    }
  };
}

export default createHelpHandler();

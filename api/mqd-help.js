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

      const gatewayToken = env.AI_GATEWAY_API_KEY || env.VERCEL_OIDC_TOKEN || '';
      const openaiKey = env.OPENAI_API_KEY || '';
      if (!gatewayToken && !openaiKey) return reply(message, context, safeHistory);

      const input = [
        ...safeHistory,
        {
          role: 'user',
          content: `Current website context: page=${String(context.page || '/').slice(0,100)}, product=${String(context.product || '').slice(0,120)}, zone=${String(context.zone || '').slice(0,80)}, mobile=${!!context.mobile}.\n\nCustomer question: ${message}`
        }
      ];

      const useGateway = !!gatewayToken;
      const response = await request(useGateway ? 'https://ai-gateway.vercel.sh/v1/responses' : 'https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${useGateway ? gatewayToken : openaiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: env.MQD_HELP_MODEL || (useGateway ? 'openai/gpt-5.6-luna' : 'gpt-5.6-luna'),
          instructions: knowledge,
          input,
          max_output_tokens: 350,
          store: false
        })
      });

      const data = await response.json();
      if (!response.ok) {
        console.error('MQD help OpenAI error', response.status, data?.error?.message || data);
        return reply(message, context, safeHistory);
      }

      const answer = extractText(data);
      return answer ? res.status(200).json({ answer }) : reply(message, context, safeHistory);
    } catch (error) {
      console.error('MQD help error', error);
      return reply(message, context, safeHistory);
    }
  };
}

export default createHelpHandler();

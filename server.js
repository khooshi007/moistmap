// Serves the combined app and proxies soil analysis to Dify.
// The Dify key stays on the server; the browser never sees it.
const fs = require('fs');
const path = require('path');
const express = require('express');

// Find the settings file. Windows often hides ".txt", so ".env.txt" is accepted too.
const ENV_CANDIDATES = ['.env', '.env.txt'].map(f => path.join(__dirname, f));
const envFile = ENV_CANDIDATES.find(f => fs.existsSync(f));
if (envFile) require('dotenv').config({ path: envFile });

const PORT = Number(process.env.PORT) || 5173; // matches the address run-planner.bat prints
const DIFY_KEY = (process.env.DIFY_API_KEY || '').trim();
// Accept the common ways people write the URL and turn them into <server>/v1
function normaliseBase(raw) {
  let b = (raw || 'https://api.dify.ai/v1').trim().replace(/\/+$/, '');
  b = b.replace(/\/chat-messages$/i, '').replace(/\/+$/, '');
  if (!/\/v1$/i.test(b)) b += '/v1';
  return b;
}
const DIFY_BASE = normaliseBase(process.env.DIFY_BASE_URL);
const configured = !!DIFY_KEY && !DIFY_KEY.includes('your-dify');
const LANG_NAMES = { en: 'English', mr: 'Marathi', hi: 'Hindi' };

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Dify conversation ids per browser session, so follow-up questions keep context
const conversations = new Map();

function buildQuery({ location, imageStats, question, plan, lang }) {
  const loc = location && Number.isFinite(location.lat)
    ? `Latitude ${location.lat}, Longitude ${location.lng}, GPS accuracy ${Math.round(location.accuracy_m)} m (from the phone's GPS).`
    : 'Location: not provided (GPS permission not granted).';

  const img = imageStats
    ? `Camera image indicators (computed on the phone from a 64x64 center crop, NOT a soil moisture measurement): ${JSON.stringify(imageStats)}.`
    : 'Camera image: not provided.';

  const language = LANG_NAMES[lang] || 'English';

  return [
    'SMARTPHONE-ONLY SOIL ESTIMATION REQUEST.',
    `Write the whole answer in ${language}${language === 'English' ? '' : `, using ${language} section headings in the same order`}. Use simple words a farmer can follow.`,
    'No physical soil sensor is used. Do not claim the camera measures moisture, pH, NPK or fertility directly.',
    'The phone has no reliable soil or ambient temperature reading; do not use battery temperature as soil temperature.',
    loc,
    img,
    plan ? `Crop planning context from the planner app (screening only): ${plan}` : 'Crop planning context: none entered.',
    'Do not choose a single crop for the farmer. Compare options and say that a local expert (for example KVK Nagpur) must confirm before sowing.',
    question ? `User question: ${question}` : 'User question: Estimate the soil moisture category and give irrigation guidance.',
    'Respond in this order: Location / Soil Moisture Analysis (Very Dry, Dry, Moderate, Moist or Very Moist, with reasoning) / Soil Fertility Analysis / Soil Image Analysis / Environmental Conditions / Agricultural Recommendations / Confidence Level / Data Sources / Limitations / Final Summary.',
    'If reliable data is missing, say so instead of guessing numbers.'
  ].join('\n');
}

// Plain-language help for the most common Dify errors
function explainDifyError(status, message) {
  const detail = message ? ` Dify said: "${message}".` : '';
  if (status === 404) {
    return `Dify returned 404 (not found). The address used is ${DIFY_BASE}/chat-messages. ` +
      'Check DIFY_BASE_URL in .env: use https://api.dify.ai/v1 for Dify Cloud, or your own server address ending in /v1. ' +
      'Also check that the key belongs to a Chat or Agent app (a Workflow app needs a different API).' + detail;
  }
  if (status === 401) return 'Dify rejected the API key (401). Copy the key again from the app\'s API Access page into .env.' + detail;
  if (status === 400) return 'Dify rejected the request (400).' + detail;
  return `Dify returned HTTP ${status}.` + detail;
}

app.get('/api/status', (req, res) => {
  res.json({ configured, envFile: envFile ? path.basename(envFile) : null });
});

// Read Dify's server-sent events and join the answer pieces.
async function readStream(body) {
  const decoder = new TextDecoder();
  let buffer = '', answer = '', conversationId = '', error = '';

  const handle = line => {
    if (!line.startsWith('data:')) return;
    let ev;
    try { ev = JSON.parse(line.slice(5).trim()); } catch (e) { return; }
    if (ev.conversation_id) conversationId = ev.conversation_id;
    if (ev.event === 'agent_message' || ev.event === 'message') answer += ev.answer || '';
    if (ev.event === 'error') error = ev.message || ev.code || 'unknown error';
  };

  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      handle(buffer.slice(0, idx).replace(/\r$/, ''));
      buffer = buffer.slice(idx + 1);
    }
  }
  if (buffer.trim()) handle(buffer.trim());
  return { answer, conversationId, error };
}

app.post('/api/analyze', async (req, res) => {
  if (!configured) {
    return res.status(500).json({ error: 'DIFY_API_KEY is not set. Put it in the .env file in the project folder.' });
  }

  const body = req.body || {};
  const sessionId = String(body.sessionId || 'anonymous').slice(0, 100);
  const location = body.location || null;
  const imageStats = body.imageStats || null;
  const question = String(body.question || '').slice(0, 2000);
  const plan = String(body.plan || '').slice(0, 1500);
  const lang = LANG_NAMES[body.lang] ? body.lang : 'en';

  try {
    const difyRes = await fetch(`${DIFY_BASE}/chat-messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${DIFY_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream'
      },
      body: JSON.stringify({
        inputs: {},
        query: buildQuery({ location, imageStats, question, plan, lang }),
        // Agent apps only accept streaming; we collect the stream into one answer
        response_mode: 'streaming',
        ...(conversations.get(sessionId) ? { conversation_id: conversations.get(sessionId) } : {}),
        user: sessionId
      })
    });

    if (!difyRes.ok) {
      const data = await difyRes.json().catch(() => ({}));
      return res.status(difyRes.status).json({ error: explainDifyError(difyRes.status, data.message) });
    }

    const { answer, conversationId, error } = await readStream(difyRes.body);
    if (error) return res.status(502).json({ error: 'Dify reported an error: ' + error });
    if (conversationId) conversations.set(sessionId, conversationId);
    res.json({ answer: answer.trim() || '(empty response from agent)' });
  } catch (err) {
    res.status(502).json({ error: `Could not reach Dify: ${err.message}` });
  }
});

const server = app.listen(PORT, () => {
  console.log(`Sowing Planner + MoistMap running at http://localhost:${PORT}`);
  console.log('Press Ctrl+C to stop.');
  if (envFile) console.log(`Settings loaded from: ${path.basename(envFile)}`);
  else console.log(`WARNING: no .env file found in ${__dirname}. Create a file named exactly ".env" here.`);
  if (!configured) console.log('WARNING: DIFY_API_KEY is missing or still the placeholder in the .env file.');
  console.log(`Soil analysis endpoint: ${DIFY_BASE}/chat-messages`);
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Close the other app or set PORT in .env.`);
  else console.error(err);
  process.exit(1);
});

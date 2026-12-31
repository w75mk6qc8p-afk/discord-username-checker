const express = require('express');
const path = require('path');
const { ProxyAgent } = require('undici');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// بروكسي اختياري من متغيرات البيئة PROXIES (مفصولة بفاصلة أو سطر جديد)
const proxyList = (process.env.PROXIES || '')
  .split(/[\n,]+/)
  .map(s => s.trim())
  .filter(Boolean);

const agentCache = new Map();
let proxyIndex = 0;

function getAgent() {
  if (!proxyList.length) return null;
  const proxyUrl = proxyList[proxyIndex % proxyList.length];
  proxyIndex++;
  if (!agentCache.has(proxyUrl)) {
    agentCache.set(proxyUrl, new ProxyAgent(proxyUrl));
  }
  return agentCache.get(proxyUrl);
}

app.post('/api/check', async (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ status: 'invalid' });

  try {
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Origin': 'https://discord.com',
        'Referer': 'https://discord.com/'
      },
      body: JSON.stringify({ username })
    };

    const agent = getAgent();
    if (agent) options.dispatcher = agent;

    const response = await fetch('https://discord.com/api/v9/unique-username/username-attempt-unauthed', options);

    if (response.status === 429) {
      const data = await response.json().catch(() => ({}));
      return res.json({
        status: 'rate_limit',
        retry_after: Number(data.retry_after) || 3
      });
    }

    if (response.status === 403 || response.status >= 500) {
      return res.json({ status: 'rate_limit', retry_after: 8 });
    }

    const data = await response.json().catch(() => ({}));

    if (data.taken === false) {
      return res.json({ status: 'available' });
    } else if (data.taken === true) {
      return res.json({ status: 'taken' });
    } else {
      return res.json({ status: 'invalid' });
    }
  } catch (err) {
    return res.json({ status: 'error' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

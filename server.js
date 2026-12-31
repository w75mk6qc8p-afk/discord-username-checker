const express = require('express');
const path = require('path');
const dns = require('dns');

// تفضيل IPv4 لتجنب مشاكل الاتصال في Render
dns.setDefaultResultOrder('ipv4first');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function askDiscord(username) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch('https://discord.com/api/v9/unique-username/username-attempt-unauthed', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Origin': 'https://discord.com',
        'Referer': 'https://discord.com/',
        'x-discord-locale': 'en-US',
        'x-debug-options': 'bugReporterEnabled'
      },
      body: JSON.stringify({ username })
    });

    if (response.status === 429) {
      const data = await response.json().catch(() => ({}));
      return { status: 'rate_limit', retry_after: Number(data.retry_after) || 3 };
    }

    if (response.status === 403 || response.status >= 500) {
      return { status: 'rate_limit', retry_after: 5 };
    }

    const data = await response.json().catch(() => null);
    if (!data) return { status: 'error', reason: 'bad_response' };

    if (data.taken === false) return { status: 'available' };
    if (data.taken === true) return { status: 'taken' };
    return { status: 'invalid' };
  } catch (err) {
    return {
      status: 'error',
      reason: err.name === 'AbortError' ? 'timeout' : String(err.message || 'network_error')
    };
  } finally {
    clearTimeout(timer);
  }
}

app.post('/api/check', async (req, res) => {
  const { username } = req.body || {};
  if (!username) return res.status(400).json({ status: 'invalid' });

  const result = await askDiscord(username);
  res.json(result);
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});

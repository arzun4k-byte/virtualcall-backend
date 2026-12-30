require('dotenv').config();
const express = require('express');
const cors = require('cors');
const twilio = require('twilio');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 1. Health check (App ke "Test connection" button ke liye)
app.get('/api/health', (req, res) => {
  res.json({ ok: true, status: 'running' });
});

// 2. Twilio Access Token (Browser/App se live call karne ke liye)
app.get('/api/token', (req, res) => {
  const identity = req.query.identity || 'user';
  const { AccessToken } = twilio.jwt;
  const { VoiceGrant } = AccessToken;

  const token = new AccessToken(
    process.env.TWILIO_ACCOUNT_SID,
    process.env.TWILIO_API_KEY,
    process.env.TWILIO_API_SECRET,
    { identity }
  );

  const voiceGrant = new VoiceGrant({
    outgoingApplicationSid: process.env.TWILIO_TWIML_APP_SID,
    incomingAllow: true
  });

  token.addGrant(voiceGrant);
  res.json({ token: token.toJwt(), identity });
});

// 3. Twilio TwiML Voice Webhook (Call connect karne ke liye)
app.post('/api/voice', (req, res) => {
  const to = req.body.To;
  const from = req.body.From || process.env.TWILIO_CALLER_ID;
  const twiml = new twilio.twiml.VoiceResponse();

  if (to) {
    const dial = twiml.dial({ callerId: from });
    dial.number(to);
  } else {
    twiml.say('No number provided.');
  }

  res.type('text/xml');
  res.send(twiml.toString());
});

// 4. Exotel Call Endpoint (Callback flow ke liye)
app.post('/api/call', async (req, res) => {
  const { to, from } = req.body;
  const sid = process.env.EXOTEL_SID;
  const apiKey = process.env.EXOTEL_API_KEY;
  const apiToken = process.env.EXOTEL_API_TOKEN;
  const callerId = from || process.env.EXOTEL_CALLER_ID;

  try {
    const url = `https://api.exotel.com/v1/Accounts/${sid}/Calls/connect.json`;
    const auth = Buffer.from(`${apiKey}:${apiToken}`).toString('base64');
    const body = new URLSearchParams({
      From: callerId,
      To: to,
      CallerId: callerId
    });

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    });

    const data = await response.json();
    res.status(response.ok ? 200 : 400).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`VirtualCall backend running on port ${PORT}`));

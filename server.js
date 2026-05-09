const express = require('express');
const cors = require('cors');
const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Helper: parse CSV ────────────────────────────────────────────────────────
function parseCSV(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', row => results.push(row))
      .on('end', () => resolve(results))
      .on('error', reject);
  });
}

// Cache parsed data
let complaintsCache = null;
let districtsCache = null;
let officesCache = null;
let policeStationsCache = null;

async function loadData() {
  if (!complaintsCache) {
    const all = await parseCSV(path.join(__dirname, 'public', 'complaints.csv'));
    // Filter only valid rows (those with a statusGroup)
    complaintsCache = all.filter(r => r.statusGroup && r.statusGroup.trim() !== '');
    console.log(`Loaded ${complaintsCache.length} valid complaints (out of ${all.length} total rows)`);
  }
  if (!districtsCache) districtsCache = await parseCSV(path.join(__dirname, 'public', 'districts.csv'));
  if (!officesCache) officesCache = await parseCSV(path.join(__dirname, 'public', 'offices.csv'));
  if (!policeStationsCache) policeStationsCache = await parseCSV(path.join(__dirname, 'public', 'police-stations.csv'));
}

// ─── API: Summary stats ───────────────────────────────────────────────────────
app.get('/api/summary', async (req, res) => {
  try {
    await loadData();
    const data = complaintsCache;

    const total = data.length;
    const disposed = data.filter(r => r.statusGroup === 'disposed').length;
    const pending = data.filter(r => r.statusGroup === 'pending').length;
    const unknown = data.filter(r => r.statusGroup === 'unknown').length;

    const countBy = (field) => data.reduce((acc, r) => {
      const key = r[field] || 'Unknown';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    const topN = (obj, n = 10) =>
      Object.fromEntries(Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n));

    res.json({
      total, disposed, pending, unknown,
      statusCounts: topN(countBy('statusOfComplaint'), 15),
      receptionMode: countBy('receptionMode'),
      classOfIncident: topN(countBy('classOfIncident'), 15),
      complaintSource: topN(countBy('complaintSource'), 12),
      complainantType: countBy('complainantType'),
      typeOfComplaint: countBy('typeOfComplaint'),
      districtCounts: topN(countBy('addressDistrict'), 20),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── API: Complaints list (paginated + filtered) ───────────────────────────────
app.get('/api/complaints', async (req, res) => {
  try {
    await loadData();
    let data = [...complaintsCache];

    const { page = 1, limit = 20, search = '', status = '', category = '', district = '' } = req.query;

    if (search) {
      const q = search.toLowerCase();
      data = data.filter(r =>
        (r.firstName || '').toLowerCase().includes(q) ||
        (r.lastName || '').toLowerCase().includes(q) ||
        (r.complDesc || '').toLowerCase().includes(q) ||
        (r.complSrno || '').toString().includes(q)
      );
    }
    if (status) data = data.filter(r => r.statusGroup === status);
    if (category) data = data.filter(r => r.classOfIncident === category);
    if (district) data = data.filter(r => (r.addressDistrict || '').toUpperCase() === district.toUpperCase());

    const total = data.length;
    const start = (parseInt(page) - 1) * parseInt(limit);
    const slice = data.slice(start, start + parseInt(limit)).map(r => ({
      complSrno: r.complSrno,
      complRegNum: r.complRegNum,
      firstName: r.firstName,
      lastName: r.lastName,
      statusGroup: r.statusGroup,
      statusOfComplaint: r.statusOfComplaint,
      classOfIncident: r.classOfIncident,
      receptionMode: r.receptionMode,
      district: r.addressDistrict,
      complaintSource: r.complaintSource,
      typeOfComplaint: r.typeOfComplaint,
      complDesc: (r.complDesc || '').slice(0, 400),
      mobile: r.mobile,
      age: r.age,
      ioDetails: r.ioDetails,
      disposalDate: r.disposalDate,
    }));

    res.json({ total, page: parseInt(page), limit: parseInt(limit), data: slice });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── API: Single complaint detail ─────────────────────────────────────────────
app.get('/api/complaints/:srno', async (req, res) => {
  try {
    await loadData();
    const r = complaintsCache.find(c => c.complSrno === req.params.srno);
    if (!r) return res.status(404).json({ error: 'Not found' });
    res.json(r);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── API: Districts ───────────────────────────────────────────────────────────
app.get('/api/districts', async (req, res) => {
  try {
    await loadData();
    res.json(districtsCache);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── API: Police Stations (optionally filtered by districtId) ─────────────────
app.get('/api/police-stations', async (req, res) => {
  try {
    await loadData();
    const { districtId } = req.query;
    const data = districtId
      ? policeStationsCache.filter(ps => ps.districtId === districtId)
      : policeStationsCache;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── API: Offices ─────────────────────────────────────────────────────────────
app.get('/api/offices', async (req, res) => {
  try {
    await loadData();
    res.json(officesCache);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── API: AI Analyse (proxy to Anthropic) ─────────────────────────────────────
app.post('/api/ai/analyse', async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'question required' });

    const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY;
    if (!ANTHROPIC_KEY) return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set in .env' });

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 600,
        system: `You are an AI analyst for PHQ (Police Headquarters) Haryana, India.
Data for April 2026: Total valid complaints: 20,654 | Disposed: 13,348 (64.6%) | Pending: 7,294 (35.3%) | Unknown: 12
Top pending: EO Not Assigned (4,239), EO Assigned-Report Pending (2,817), Report Not Approved (238)
Top disposed: Non-cognizable (10,338), Civil nature (1,215), Preventive Action (470), False (320), FIR Registered (280)
Crime categories: Miscellaneous (10,054), IPC/BNS (6,104), Crime Against Women (1,411), Property/Land (1,055), Economic (493), Security (335), Cyber Fraud (96), SC/ST (83)
Top districts: Gurugram (4,925), Faridabad (4,057), Ambala (2,566), Bhiwani (2,352), Fatehabad (1,711)
458 police stations, 28 districts, 1,341 offices.
Answer concisely and give actionable insights.`,
        messages: [{ role: 'user', content: question }],
      }),
    });

    const data = await response.json();
    const text = data.content?.map(c => c.text || '').join('') || 'No response.';
    res.json({ answer: text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── API: AI Classify complaint ───────────────────────────────────────────────
app.post('/api/ai/classify', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) return res.status(400).json({ error: 'text required' });

    const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY;
    if (!ANTHROPIC_KEY) return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set in .env' });

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 400,
        system: `You are a police complaint classifier for Haryana Police PHQ. Given a complaint description, respond in JSON with fields: category (one of: Miscellaneous/Other IPC/BNS Crimes/Crime Against Women/Property/Land Dispute/Cyber Financial Fraud/Security Threat/Matrimonial Dispute/Crime Against SC/ST/Other Economic Offence), priority (High/Medium/Low), reason (1 sentence), recommendedAction (1-2 sentences), unit (which police unit should handle). Return only valid JSON.`,
        messages: [{ role: 'user', content: text }],
      }),
    });

    const data = await response.json();
    const raw = data.content?.map(c => c.text || '').join('') || '{}';
    try {
      const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim());
      res.json(parsed);
    } catch {
      res.json({ raw });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Catch-all: serve index.html ──────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚔 PHQ Dashboard running at http://localhost:${PORT}`);
  console.log(`📊 API available at http://localhost:${PORT}/api/summary\n`);
});

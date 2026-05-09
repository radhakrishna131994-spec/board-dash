# 🚔 PHQ Complaint Monitoring Dashboard
**Haryana Police · April 2026**

A full-stack web portal for monitoring PHQ complaint status, powered by Node.js + Express backend, static HTML/JS frontend, and Claude AI for intelligent analysis.

---

## 📊 Data Summary
| Metric | Value |
|--------|-------|
| Total valid complaints | 20,654 |
| Disposed | 13,348 (64.6%) |
| Pending | 7,294 (35.3%) |
| Unknown status | 12 |
| Districts | 28 |
| Police Stations | 458 |
| Offices | 1,341 |

---

## 🗂 Project Structure
```
phq-dashboard/
├── public/
│   ├── index.html          ← Main dashboard (frontend)
│   ├── complaints.csv      ← April 2026 complaints data
│   ├── districts.csv       ← District master data
│   ├── offices.csv         ← Office master data
│   └── police-stations.csv ← Police station master data
├── server.js               ← Express backend + REST API
├── package.json
├── .env.example            ← Copy to .env and fill keys
├── netlify.toml            ← Netlify deploy config
├── vercel.json             ← Vercel deploy config
└── README.md
```

---

## 🚀 Quick Start (Local)

### 1. Install dependencies
```bash
cd phq-dashboard
npm install
```

### 2. Set up environment
```bash
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY
```

### 3. Run the server
```bash
npm start
# → http://localhost:3000
```

For development with auto-reload:
```bash
npm run dev
# requires: npm install -g nodemon
```

---

## 🌐 Deployment Options

### Option A — Vercel (Recommended, Free)
```bash
# 1. Install Vercel CLI
npm install -g vercel

# 2. Login
vercel login

# 3. Deploy
vercel --prod

# 4. Set environment variable in Vercel dashboard:
#    ANTHROPIC_API_KEY = your_key
```
Your dashboard will be live at: `https://phq-dashboard.vercel.app`

---

### Option B — Netlify (Static only, Free)
```bash
# 1. Install Netlify CLI
npm install -g netlify-cli

# 2. Login
netlify login

# 3. Deploy static files
netlify deploy --prod --dir=public

# Note: Backend API won't work in static mode.
# AI features use the Anthropic API directly from the browser.
```

---

### Option C — Surge.sh (Simplest, Free)
```bash
# 1. Install surge
npm install -g surge

# 2. Deploy
surge public/ phq-haryana-dashboard.surge.sh
```
Live at: `https://phq-haryana-dashboard.surge.sh`

---

### Option D — Any VPS / Cloud Server (Ubuntu)
```bash
# On your server:
git clone <your-repo-url>
cd phq-dashboard
npm install
cp .env.example .env
nano .env  # add ANTHROPIC_API_KEY

# Run with PM2 (process manager)
npm install -g pm2
pm2 start server.js --name phq-dashboard
pm2 save
pm2 startup

# Nginx reverse proxy (optional, for port 80)
# /etc/nginx/sites-available/phq
server {
    listen 80;
    server_name your-domain.com;
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

## 🔌 REST API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/summary` | Dashboard stats & counts |
| GET | `/api/complaints?page=1&limit=20&search=&status=&category=&district=` | Paginated complaints |
| GET | `/api/complaints/:srno` | Single complaint detail |
| GET | `/api/districts` | All 28 districts |
| GET | `/api/police-stations?districtId=` | Police stations (optionally filtered) |
| GET | `/api/offices` | All 1,341 offices |
| POST | `/api/ai/analyse` | AI analysis (`{ question: "..." }`) |
| POST | `/api/ai/classify` | Classify complaint (`{ text: "..." }`) |

---

## 🤖 AI Features
- **AI Analyst** — Ask natural language questions about the complaints data
- **Complaint Classifier** — Paste raw complaint text; get category, priority, recommended action, and handling unit

Requires `ANTHROPIC_API_KEY` in `.env`.

---

## 🛠 Tech Stack
- **Frontend**: Vanilla HTML/CSS/JS, Chart.js
- **Backend**: Node.js, Express
- **Data**: CSV files (parsed at runtime, cached in memory)
- **AI**: Anthropic Claude (`claude-sonnet-4-20250514`)
- **Deploy**: Vercel / Netlify / Surge / VPS

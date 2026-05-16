# Cron Job Test

A demonstration of how GitHub Actions can act as a cron job for a Render-hosted service. This app monitors and visualizes scheduled cron executions from GitHub Actions.

---

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/cronjob-test.git
cd cronjob-test

# 2. Install dependencies
npm install

# 3. Copy environment file
cp .env.example .env

# 4. Run locally
npm start
```

Visit http://localhost:3000 to see the dashboard.

---

## Project Structure

```
cronjob-test/
├── .github/
│   └── workflows/
│       └── cron.yml          # GitHub Actions workflow (runs every 10 min)
├── client/
│   └── index.html            # Dashboard frontend with Chart.js
├── data/
│   └── .gitkeep              # Stores cron-logs.json (runtime created)
├── server/
│   └── index.js              # Express server with API endpoints
├── .env.example              # Environment variables template
├── .gitignore                # Git ignore rules
├── Dockerfile                # Container build instructions
├── package.json              # Node.js dependencies
├── render.yaml               # Render blueprint configuration
└── README.md                 # This file
```

---

## Features

### API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Dashboard UI |
| `/cron-hit` | POST | Called by GitHub Actions |
| `/logs` | GET | Returns all cron execution logs |
| `/stats` | GET | Returns aggregated statistics |
| `/health` | GET | Health check endpoint |

### Dashboard Features

- Total cron runs counter
- Last execution time display
- Uptime percentage
- Real-time chart of cron runs (last 24 hours)
- Auto-refresh every 30 seconds
- Dark mode support
- Missed cron detection (>15 minutes = RED status)
- Analytics: runs per hour, missed crons, average interval

---

## Local Development

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create environment file:**
   ```bash
   cp .env.example .env
   ```

3. **Generate a secure token:**
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Copy the output and set it as `CRON_TOKEN` in your `.env` file.

4. **Start the server:**
   ```bash
   npm run dev
   # or
   npm start
   ```

5. **Test the endpoints:**
   ```bash
   # Health check
   curl http://localhost:3000/health

   # Manual cron hit
   curl -X POST http://localhost:3000/cron-hit \
     -H "Content-Type: application/json" \
     -H "x-cron-token: your-token" \
     -d '{"token":"your-token","timestamp":"'$(date -u +%Y-%m-%dT%H:%M:%SZ)'","runId":"test-123","source":"manual"}'

   # View logs
   curl http://localhost:3000/logs
   ```

---

## Deployment to Render

### Option 1: Blueprint Deployment (Recommended)

1. **Push to GitHub:**
   ```bash
   git add .
   git commit -m "Initial commit"
   git push origin main
   ```

2. **Connect to Render:**
   - Go to [Render Dashboard](https://dashboard.render.com/)
   - Click "New" → "Blueprint"
   - Connect your GitHub repository
   - Render will detect `render.yaml`

3. **Configure Secrets:**
   - After connecting, you'll see the CRON_TOKEN env var
   - Or go to the service settings and add:
     - Key: `CRON_TOKEN`
     - Value: A secure token (generate as shown above)

4. **Deploy:**
   - Click "Create New Resource"
   - Wait for deployment to complete
   - Get your service URL (e.g., `https://cronjob-test.onrender.com`)

### Option 2: Manual Deployment

1. **Create a new Web Service on Render**
2. **Connect your GitHub repository**
3. **Configure:**
   - Build Command: `npm install`
   - Start Command: `npm start`
4. **Add Environment Variable:**
   - `CRON_TOKEN` = your secure token
5. **Deploy**

---

## GitHub Actions Setup

### Automatic (via render.yaml)

The `render.yaml` file automatically configures your GitHub Actions to deploy on push.

### Manual Configuration

1. **Go to your GitHub repository**
2. **Navigate to Settings → Secrets and variables → Actions**
3. **Add these secrets:**

| Secret Name | Value |
|-------------|-------|
| `RENDER_URL` | Your Render service URL (e.g., `https://cronjob-test.onrender.com`) |
| `CRON_TOKEN` | The same token you set in your `.env` file |

4. **The workflow runs automatically:**
   - Every 10 minutes (via cron schedule)
   - You can also trigger manually from GitHub Actions tab

### Test the Workflow

```bash
# Manually trigger from GitHub UI:
# Repository → Actions → Cron Job → Run workflow
```

---

## API Documentation

### POST /cron-hit

Called by GitHub Actions every 10 minutes.

**Headers:**
```
Content-Type: application/json
x-cron-token: your-cron-token
```

**Request Body:**
```json
{
  "token": "your-cron-token",
  "timestamp": "2024-01-15T10:30:00Z",
  "runId": "1234567890",
  "source": "github-actions"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Cron hit recorded successfully",
  "log": {
    "id": 1705315800000,
    "timestamp": "2024-01-15T10:30:00Z",
    "sourceIP": "203.0.113.1",
    "runId": "1234567890",
    "source": "github-actions",
    "status": "success",
    "responseTime": 5
  }
}
```

### GET /stats

Returns aggregated statistics for the dashboard.

**Response:**
```json
{
  "success": true,
  "totalRuns": 150,
  "successfulRuns": 148,
  "failedRuns": 2,
  "lastExecution": {...},
  "uptimePercentage": 98.7,
  "status": "green",
  "hourlyStats": [...],
  "missedCrons": [...],
  "averageInterval": 10,
  "recentRuns": [...]
}
```

### GET /health

Health check endpoint for monitoring.

**Response:**
```json
{
  "success": true,
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00Z",
  "uptime": 3600,
  "totalLogs": 150,
  "version": "1.0.0"
}
```

---

## Dashboard Screenshots

<!-- Replace these with actual screenshots after running the app -->

### Dashboard Overview
![Dashboard](https://via.placeholder.com/800x400?text=Dashboard+Overview)

### Dark Mode
![Dark Mode](https://via.placeholder.com/800x400?text=Dark+Mode+Dashboard)

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | Server port (default: 3000) |
| `CRON_TOKEN` | Yes | Authentication token for /cron-hit |
| `NODE_ENV` | No | Environment (development/production) |

---

## Security Considerations

1. **Token Security:** Use a strong, random token in production
2. **Rate Limiting:** Currently not implemented (can be added)
3. **IP Filtering:** The server logs source IP for debugging
4. **HTTPS:** Render provides SSL automatically

---

## Troubleshooting

### Cron not hitting your service?

1. Check GitHub Actions secrets are configured correctly
2. Verify the RENDER_URL doesn't have trailing slash
3. Check GitHub Actions logs for errors

### Dashboard not updating?

1. Check browser console for errors
2. Verify the API endpoints return data: `/stats`, `/logs`
3. Check server logs for errors

### Service paused on Render?

- Free tier services pause after 15 minutes of inactivity
- GitHub Actions will wake it up when it runs

---

## Extending the Project

Here are some ideas for extending this project:

- [ ] Add rate limiting to API endpoints
- [ ] Add basic authentication for /cron-hit
- [ ] Add WebSocket for real-time updates
- [ ] Add email alerts for missed crons
- [ ] Add data export functionality
- [ ] Add more analytics (daily/weekly/monthly reports)
- [ ] Add user authentication for dashboard
- [ ] Add mobile-responsive improvements
- [ ] Use a proper database (PostgreSQL) instead of JSON file

---

## Technologies Used

- **Backend:** Node.js, Express.js
- **Frontend:** Vanilla JavaScript, Chart.js
- **Deployment:** Render (free tier)
- **Automation:** GitHub Actions
- **Container:** Docker

---

## License

MIT License - feel free to use this for learning or as a starting point for your projects.

---

## Support

If you encounter issues:

1. Check the [Troubleshooting](#troubleshooting) section
2. Review GitHub Actions workflow logs
3. Check Render service logs
4. Open an issue on GitHub

---

## Acknowledgments

- Chart.js for the visualization
- Express.js for the server
- Render for hosting
- GitHub Actions for cron scheduling
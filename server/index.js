/**
 * Cron Job Test Server
 * 
 * This Express server acts as a backend for a cron job monitoring dashboard.
 * It receives cron hits from GitHub Actions, stores execution logs,
 * and serves data to the frontend dashboard.
 * 
 * Endpoints:
 * - POST /cron-hit - Called by GitHub Actions cron workflow
 * - GET /logs - Returns all cron execution logs
 * - GET /stats - Returns aggregated statistics
 * - GET /health - Health check endpoint
 * - GET / - Serves the dashboard frontend
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, '..', 'data', 'cron-logs.json');
const CRON_TOKEN = process.env.CRON_TOKEN || 'default-token-change-me';
const MISSED_CRON_THRESHOLD_MINUTES = 15;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'client')));

// Initialize data file if it doesn't exist
function initializeDataFile() {
  if (!fs.existsSync(path.join(__dirname, '..', 'data'))) {
    fs.mkdirSync(path.join(__dirname, '..', 'data'), { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ logs: [], createdAt: new Date().toISOString() }, null, 2));
  }
}

// Read logs from file
function readLogs() {
  try {
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return { logs: [] };
  }
}

// Write logs to file
function writeLogs(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

/**
 * POST /cron-hit
 * Called by GitHub Actions every 10 minutes
 * Expects a JSON body with: { token, timestamp, runId, source }
 */
app.post('/cron-hit', (req, res) => {
  const { token, timestamp, runId, source } = req.body;
  const clientToken = req.headers['x-cron-token'] || req.body.token;

  // Verify authentication token
  if (clientToken !== CRON_TOKEN) {
    const logEntry = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      sourceIP: req.ip || req.connection.remoteAddress || 'unknown',
      runId: runId || 'unauthorized',
      source: source || 'unknown',
      status: 'failed',
      error: 'Invalid token',
      responseTime: 0
    };
    
    const data = readLogs();
    data.logs.push(logEntry);
    writeLogs(data);
    
    return res.status(401).json({ 
      success: false, 
      message: 'Invalid authentication token',
      log: logEntry
    });
  }

  const startTime = Date.now();
  const logEntry = {
    id: Date.now(),
    timestamp: timestamp || new Date().toISOString(),
    sourceIP: req.ip || req.connection.remoteAddress || 'unknown',
    runId: runId || 'unknown',
    source: source || 'github-actions',
    status: 'success',
    responseTime: 0
  };

  // Save the log entry
  const data = readLogs();
  data.logs.push(logEntry);
  
  // Keep only last 1000 entries to prevent file from growing too large
  if (data.logs.length > 1000) {
    data.logs = data.logs.slice(-1000);
  }
  
  writeLogs(data);

  const responseTime = Date.now() - startTime;
  logEntry.responseTime = responseTime;

  console.log(`[CRON-HIT] Run ID: ${logEntry.runId}, Time: ${logEntry.timestamp}, IP: ${logEntry.sourceIP}`);

  res.json({
    success: true,
    message: 'Cron hit recorded successfully',
    log: logEntry
  });
});

/**
 * GET /logs
 * Returns all cron execution logs
 * Optional query params: ?limit=100&offset=0
 */
app.get('/logs', (req, res) => {
  const data = readLogs();
  const limit = parseInt(req.query.limit) || 100;
  const offset = parseInt(req.query.offset) || 0;
  
  const logs = data.logs.slice(-limit).reverse();
  
  res.json({
    success: true,
    total: data.logs.length,
    logs: logs,
    limit,
    offset
  });
});

/**
 * GET /stats
 * Returns aggregated statistics for the dashboard
 * Includes: total runs, last run time, uptime, hourly stats, missed crons
 */
app.get('/stats', (req, res) => {
  const data = readLogs();
  const logs = data.logs;
  
  if (logs.length === 0) {
    return res.json({
      success: true,
      totalRuns: 0,
      lastExecution: null,
      uptimePercentage: 0,
      status: 'red',
      message: 'No cron jobs recorded yet',
      hourlyStats: [],
      missedCrons: [],
      averageInterval: null,
      recentRuns: []
    });
  }

  // Sort logs by timestamp
  const sortedLogs = [...logs].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  
  // Get last execution time
  const lastExecution = logs[logs.length - 1];
  
  // Calculate uptime (successful runs / total attempts)
  const successfulRuns = logs.filter(l => l.status === 'success').length;
  const uptimePercentage = (successfulRuns / logs.length) * 100;
  
  // Check if last cron was within expected interval (15 minutes for 5-min cron)
  const lastRunTime = new Date(lastExecution.timestamp);
  const now = new Date();
  const minutesSinceLastRun = (now - lastRunTime) / (1000 * 60);
  const status = minutesSinceLastRun > MISSED_CRON_THRESHOLD_MINUTES ? 'red' : 'green';
  
  // Calculate 5-minute interval stats for the last 24 hours
  const intervalStats = [];
  const nowInterval = new Date();
  nowInterval.setSeconds(0, 0);
  nowInterval.setMinutes(Math.floor(nowInterval.getMinutes() / 5) * 5);
  const totalIntervals = 288; // 24 hours * 12 (5-min intervals)
  
  for (let i = totalIntervals - 1; i >= 0; i--) {
    const intervalStart = new Date(nowInterval.getTime() - i * 5 * 60 * 1000);
    const intervalEnd = new Date(intervalStart.getTime() + 5 * 60 * 1000);
    
    const runsInInterval = logs.filter(l => {
      let logTime;
      try {
        // Handle invalid timestamps like "${ISO_TIMESTAMP}"
        if (l.timestamp.includes('${') || l.timestamp.includes('{{')) {
          logTime = new Date(); // Use current time for invalid timestamps
        } else {
          logTime = new Date(l.timestamp);
        }
      } catch (e) {
        logTime = new Date();
      }
      return logTime >= intervalStart && logTime < intervalEnd && l.status === 'success';
    }).length;
    
    intervalStats.push({
      interval: intervalStart.toISOString(),
      label: intervalStart.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      runs: runsInInterval
    });
  }
  
  // Calculate today's runs
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayRuns = logs.filter(l => {
    const logTime = new Date(l.timestamp);
    return logTime >= today && l.status === 'success';
  }).length;
  
  // Detect missed crons (gaps > 15 minutes between successful runs)
  const missedCrons = [];
  for (let i = 1; i < sortedLogs.length; i++) {
    const prevTime = new Date(sortedLogs[i - 1].timestamp);
    const currTime = new Date(sortedLogs[i].timestamp);
    const minutesBetween = (currTime - prevTime) / (1000 * 60);
    
    if (minutesBetween > MISSED_CRON_THRESHOLD_MINUTES && sortedLogs[i].status === 'success') {
      missedCrons.push({
        missedAt: currTime.toISOString(),
        expectedBy: new Date(prevTime.getTime() + 10 * 60 * 1000).toISOString(),
        actualGapMinutes: Math.round(minutesBetween),
        runId: sortedLogs[i].runId
      });
    }
  }
  
  // Calculate average interval between runs
  let averageInterval = null;
  if (sortedLogs.length > 1) {
    const intervals = [];
    for (let i = 1; i < sortedLogs.length; i++) {
      const prevTime = new Date(sortedLogs[i - 1].timestamp);
      const currTime = new Date(sortedLogs[i].timestamp);
      const minutesBetween = (currTime - prevTime) / (1000 * 60);
      if (minutesBetween > 0 && minutesBetween < 60) { // Only count reasonable intervals
        intervals.push(minutesBetween);
      }
    }
    if (intervals.length > 0) {
      averageInterval = Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length);
    }
  }
  
  // Get recent 10 runs
  const recentRuns = logs.slice(-10).reverse();

  res.json({
    success: true,
    totalRuns: logs.length,
    successfulRuns,
    failedRuns: logs.length - successfulRuns,
    lastExecution: lastExecution,
    uptimePercentage: Math.round(uptimePercentage * 10) / 10,
    status,
    minutesSinceLastRun: Math.round(minutesSinceLastRun),
    thresholdMinutes: MISSED_CRON_THRESHOLD_MINUTES,
    intervalStats,
    todayRuns,
    missedCrons: missedCrons.slice(-10),
    averageInterval,
    recentRuns
  });
});

/**
 * GET /health
 * Simple health check endpoint
 */
app.get('/health', (req, res) => {
  const data = readLogs();
  const logs = data.logs;
  
  // Check if last cron was within expected interval
  let status = 'healthy';
  if (logs.length > 0) {
    const lastRun = new Date(logs[logs.length - 1].timestamp);
    const now = new Date();
    const minutesSinceLastRun = (now - lastRun) / (1000 * 60);
    
    if (minutesSinceLastRun > MISSED_CRON_THRESHOLD_MINUTES) {
      status = 'unhealthy';
    }
  }
  
  res.json({
    success: true,
    status,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    totalLogs: logs.length,
    version: '1.0.0'
  });
});

/**
 * GET /
 * Serve the dashboard frontend
 */
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

// Initialize and start server
initializeDataFile();

app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║  Cron Job Test Server                                      ║
║  ==========================================================  ║
║  Server running on: http://localhost:${PORT}                ║
║  Dashboard:        http://localhost:${PORT}/                ║
║  API Endpoints:                                          ║
║    - POST /cron-hit  (GitHub Actions calls this)          ║
║    - GET  /logs     (Returns all logs)                    ║
║    - GET  /stats    (Returns aggregated stats)             ║
║    - GET  /health   (Health check)                         ║
╚════════════════════════════════════════════════════════════╝
  `);
});

module.exports = app;
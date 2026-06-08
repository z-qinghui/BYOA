/**
 * Simple logger with console + file output.
 * No structured logging per requirements — plain text for easy grepping.
 */

const fs = require('fs');
const path = require('path');
const config = require('../config');

const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const CURRENT_LEVEL = LOG_LEVELS[config.logLevel] ?? 1;

// Ensure log directory exists
if (!fs.existsSync(config.logDir)) {
  fs.mkdirSync(config.logDir, { recursive: true });
}

const APP_LOG = path.join(config.logDir, 'app.log');
const ERR_LOG = path.join(config.logDir, 'error.log');

function timestamp() {
  return new Date().toISOString();
}

function format(level, label, message, meta = '') {
  const ts = timestamp();
  const metaStr = meta ? ` | ${JSON.stringify(meta)}` : '';
  return `[${ts}] [${level.toUpperCase()}] [${label}] ${message}${metaStr}`;
}

function writeFile(filePath, line) {
  try {
    fs.appendFileSync(filePath, line + '\n');
  } catch (err) {
    // Fallback to console if file write fails
    console.error('[Logger] Failed to write to file:', err.message);
  }
}

function log(level, label, message, meta) {
  if (LOG_LEVELS[level] < CURRENT_LEVEL) return;

  const line = format(level, label, message, meta);

  // Console output (colored in dev)
  if (config.isDev) {
    const colors = {
      debug: '\x1b[36m', // cyan
      info: '\x1b[32m',  // green
      warn: '\x1b[33m',  // yellow
      error: '\x1b[31m', // red
      reset: '\x1b[0m',
    };
    console.log(`${colors[level] || ''}${line}${colors.reset}`);
  } else {
    console.log(line);
  }

  // File output
  writeFile(APP_LOG, line);
  if (level === 'error') {
    writeFile(ERR_LOG, line);
  }
}

const logger = {
  debug: (label, message, meta) => log('debug', label, message, meta),
  info: (label, message, meta) => log('info', label, message, meta),
  warn: (label, message, meta) => log('warn', label, message, meta),
  error: (label, message, meta) => log('error', label, message, meta),
};

module.exports = logger;

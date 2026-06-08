require('dotenv').config();

/**
 * Centralized configuration with validation and defaults.
 * All environment variables are read here; rest of the app imports from this file.
 */

function getEnv(key, defaultValue) {
  const val = process.env[key];
  if (val === undefined || val === '') {
    if (defaultValue !== undefined) return defaultValue;
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return val;
}

const config = {
  // Server
  port: parseInt(getEnv('PORT', '3001'), 10),
  nodeEnv: getEnv('NODE_ENV', 'development'),
  isDev: getEnv('NODE_ENV', 'development') === 'development',

  // Database
  databaseUrl: getEnv('DATABASE_URL', 'file:./data/db.sqlite'),

  // JWT
  jwtSecret: getEnv('JWT_SECRET', 'aicc-demo-secret'),

  // FastGPT
  fastgptBaseUrl: getEnv('FASTGPT_BASE_URL', 'https://cloud.fastgpt.cn/api').replace(/\/$/, ''),

  // LiveKit (WebRTC + voice agent infrastructure)
  livekit: {
    host: getEnv('LIVEKIT_HOST', 'http://localhost:7880'),
    apiKey: getEnv('LIVEKIT_API_KEY', 'devkey'),
    apiSecret: getEnv('LIVEKIT_API_SECRET', 'secret'),
  },

  // MiMo ASR/TTS
  mimo: {
    apiKey: getEnv('MIMO_API_KEY', ''),
    apiBaseUrl: getEnv('MIMO_API_BASE_URL', 'https://api.mimo.com'),
  },

  // Max history messages passed to Agent context
  maxHistoryMessages: parseInt(getEnv('MAX_HISTORY_MESSAGES', '20'), 10),

  // Mock fallback (default: disabled, set 'true' to enable fake agent responses)
  mockFallbackEnabled: getEnv('MOCK_FALLBACK_ENABLED', 'false') === 'true',

  // Logging
  logLevel: getEnv('LOG_LEVEL', 'info'),
  logDir: getEnv('LOG_DIR', './logs'),

  // Timezone — 统一时区，默认北京时间
  timezone: getEnv('TZ', 'Asia/Shanghai'),
};

module.exports = config;

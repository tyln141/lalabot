const fs = require('fs');
const path = require('path');
const dns = require('dns');

// Automatically use Cloudflare & Google DNS inside Node.js so Windows DNS toggles don't break Discord connection
if (process.env.USE_CUSTOM_DNS !== 'false') {
  try {
    dns.setServers([
      '1.1.1.1',
      '1.0.0.1',
      '8.8.8.8',
      '8.8.4.4',
      '9.9.9.9'
    ]);

    const customResolver = new dns.Resolver();
    customResolver.setServers([
      '1.1.1.1',
      '1.0.0.1',
      '8.8.8.8',
      '8.8.4.4',
      '9.9.9.9'
    ]);

    // Globally override dns.lookup to bypass Windows OS DNS resolution for WebSockets (ws), undici, and discord.js
    const originalLookup = dns.lookup;
    dns.lookup = function(hostname, options, callback) {
      if (typeof options === 'function') {
        callback = options;
        options = {};
      }
      customResolver.resolve4(hostname, (err, addresses) => {
        if (!err && addresses && addresses.length > 0) {
          const family = 4;
          if (options && options.all) {
            return callback(null, addresses.map(addr => ({ address: addr, family })));
          }
          return callback(null, addresses[0], family);
        }
        originalLookup(hostname, options, callback);
      });
    };

    if (dns.setDefaultResultOrder) {
      dns.setDefaultResultOrder('ipv4first');
    }
  } catch (err) {
    // Custom DNS setup fallback
  }
}

const { Client, GatewayIntentBits } = require('discord.js');
const config = require('./config/config');
const createLogger = require('./utils/logger');

const logger = createLogger('system');

// Verify token exists
if (!config.discord.token) {
  logger.error('DISCORD_TOKEN is missing in the .env file! Exiting...');
  process.exit(1);
}

// Initialize client with essential intents
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages
  ]
});

// Load and register client events dynamically
const eventsPath = path.join(__dirname, 'events');
if (fs.existsSync(eventsPath)) {
  const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));
  for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    try {
      const event = require(filePath);
      if (event.name && typeof event.execute === 'function') {
        if (event.once) {
          client.once(event.name, (...args) => event.execute(...args));
        } else {
          client.on(event.name, (...args) => event.execute(...args));
        }
        logger.info(`Loaded event: ${event.name}`);
      } else {
        logger.warn(`Event file at ${file} is missing 'name' or 'execute' function.`);
      }
    } catch (err) {
      logger.error(`Failed to load event file: ${file}`, err);
    }
  }
}

// Graceful shutdown logic
const handleShutdown = () => {
  logger.info('Shutdown signal received. Stopping services and destroying client...');
  
  try {
    const youtubeService = require('./services/youtube/youtubeService');
    const kickService = require('./services/kick/kickService');
    const scheduleService = require('./services/schedule/scheduleService');
    const dashboardServer = require('./dashboard/server');
    
    youtubeService.stop();
    kickService.stop();
    scheduleService.stop();
    dashboardServer.stop();
  } catch (err) {
    logger.error('Error stopping service pollers during shutdown:', err);
  }

  client.destroy();
  logger.info('Bot shut down successfully.');
  process.exit(0);
};

process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);

// Global exception and rejection catch-alls to ensure bot survival
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Promise Rejection at promise:', reason);
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception thrown:', error);
});

// Login to Discord API
logger.info('Connecting to Discord...');
client.login(config.discord.token).catch(err => {
  logger.error('Login attempt failed. Please check your credentials.', err);
  process.exit(1);
});

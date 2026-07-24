const config = require('../../config/config');
const db = require('../../database/db');
const createLogger = require('../../utils/logger');
const { createKickLiveEmbed } = require('../../embeds/embedTemplates');
const { detectGameName } = require('../../utils/gameDetector');

const logger = createLogger('kick');

let clientInstance = null;
let checkIntervalTimer = null;
let gotScraping = null;

/**
 * Dynamically imports got-scraping to support ESM in CJS environment.
 */
async function getGotScraping() {
  if (!gotScraping) {
    const module = await import('got-scraping');
    gotScraping = module.gotScraping;
  }
  return gotScraping;
}

/**
 * Traverses an object recursively to find a value by its key.
 * Used to extract data from __NEXT_DATA__ JSON regardless of structure changes.
 * @param {object} obj - The target object to search
 * @param {string} key - The key to look for
 * @returns {*} The value of the key if found, otherwise null
 */
function findKeyInObject(obj, key) {
  if (!obj || typeof obj !== 'object') return null;
  if (obj[key] !== undefined) return obj[key];
  
  for (const k in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, k)) {
      const result = findKeyInObject(obj[k], key);
      if (result) return result;
    }
  }
  return null;
}

/**
 * Layer 1 Check: Queries Kick's internal JSON API.
 * @param {string} username - Kick username (slug)
 * @returns {Promise<object|null>} Object containing stream and channel details, or null
 */
async function fetchKickStatusApi(username) {
  const url = `https://kick.com/api/v2/channels/${username}`;
  try {
    const client = await getGotScraping();
    const response = await client({
      url,
      responseType: 'json',
      headerGeneratorOptions: {
        browsers: [{ name: 'chrome', minVersion: 120 }],
        devices: ['desktop'],
        operatingSystems: ['windows']
      },
      timeout: { request: 10000 }
    });
    
    if (response.body) {
      return { 
        livestream: response.body.livestream, 
        username: response.body.slug || username 
      };
    }
    return null;
  } catch (error) {
    logger.warn(`API check (v2) failed: ${error.message}. Retrying via API v1...`);
    return null;
  }
}

/**
 * Layer 2 Check (Fallback): Queries Kick's v1 JSON API with gotScraping.
 * @param {string} username - Kick username
 * @returns {Promise<object|null>} Object containing stream and channel details, or null
 */
async function fetchKickStatusScrape(username) {
  const url = `https://kick.com/api/v1/channels/${username}`;
  try {
    const client = await getGotScraping();
    const response = await client({
      url,
      responseType: 'json',
      headerGeneratorOptions: {
        browsers: [{ name: 'chrome', minVersion: 120 }],
        devices: ['desktop'],
        operatingSystems: ['windows']
      },
      timeout: { request: 10000 }
    });

    if (response.body) {
      return {
        livestream: response.body.livestream,
        username: response.body.slug || username
      };
    }
    return null;
  } catch (error) {
    logger.error('Kick status check (v1 API) failed.', error);
    return null;
  }
}

/**
 * Resolves the Discord text channel for announcements.
 */
async function getAnnouncementChannel() {
  if (!clientInstance) return null;
  const channelId = config.discord.liveChannelId;
  if (!channelId) {
    logger.error('Live Channel ID is not configured in .env file!');
    return null;
  }

  let channel = clientInstance.channels.cache.get(channelId);
  if (!channel) {
    try {
      channel = await clientInstance.channels.fetch(channelId);
    } catch (err) {
      logger.error(`Failed to fetch live announcement channel with ID ${channelId}`, err);
      return null;
    }
  }
  return channel;
}

/**
 * Checks the Kick channel status and triggers a Discord notification if stream is live.
 */
async function checkKickStream() {
  const username = config.kick.username;
  logger.info(`Checking Kick live status for username: ${username}...`);
  
  // Try Layer 1 (API query) first
  let result = await fetchKickStatusApi(username);
  
  // Try Layer 2 (Page HTML parse) as fallback if Layer 1 failed
  if (!result) {
    result = await fetchKickStatusScrape(username);
  }

  if (!result) {
    logger.error('Both API and scraping methods failed to check Kick status. Will retry next interval.');
    return;
  }

  const { livestream, username: resolvedUsername } = result;

  if (!livestream) {
    logger.info('Kick channel is currently offline.');
    db.clearAnnounced('kick_live');
    return;
  }

  // Retrieve livestream identifier
  const streamId = String(livestream.id);
  
  if (db.isAnnounced('kick_live', streamId)) {
    logger.info(`Kick stream is live but already announced: "${livestream.session_title}" (${streamId})`);
    return;
  }

  const announcementChannel = await getAnnouncementChannel();
  if (!announcementChannel) {
    logger.error('Cannot post Kick announcement: Discord channel not found.');
    return;
  }

  // Parse category name safely
  const rawCategoryName = (livestream.categories && livestream.categories[0] && livestream.categories[0].name) ||
                       (livestream.category && livestream.category.name) ||
                       'Belirtilmemiş';

  const categoryName = detectGameName(livestream.session_title, [], rawCategoryName);

  // Parse thumbnail URL safely
  const thumbnailUrl = (livestream.thumbnail && livestream.thumbnail.url) || null;

  // Immediately mark as announced to prevent race condition duplicates
  db.addAnnounced('kick_live', streamId);

  const streamData = {
    title: livestream.session_title,
    game: categoryName,
    thumbnail: thumbnailUrl,
    username: resolvedUsername,
    url: `https://kick.com/${resolvedUsername}`
  };

  const payload = createKickLiveEmbed(streamData);
  if (config.kick.pingRole) {
    payload.content = config.kick.pingRole;
  }

  await announcementChannel.send(payload);
  logger.info(`Announced Kick live stream: "${streamData.title}" (${streamId})`);
}

/**
 * Initializes and starts the Kick Poller.
 * @param {object} client - Discord Client Instance
 */
function start(client) {
  if (checkIntervalTimer) {
    logger.warn('Kick Service is already running.');
    return;
  }
  
  clientInstance = client;
  logger.info('Starting Kick Service poller...');
  
  // Run first check immediately, then periodically
  checkKickStream();
  
  checkIntervalTimer = setInterval(checkKickStream, config.kick.checkInterval);
}

/**
 * Stops the Kick Poller.
 */
function stop() {
  if (checkIntervalTimer) {
    clearInterval(checkIntervalTimer);
    checkIntervalTimer = null;
    logger.info('Kick Service poller stopped.');
  }
}

/**
 * Sends a test Kick live stream announcement to Discord.
 */
async function sendTestAnnouncement() {
  const channel = await getAnnouncementChannel();
  if (!channel) return false;
  const username = config.kick.username;
  const testData = {
    title: '🧪 [TEST] Canlı Yayın Test Duyurusu!',
    game: 'Sohbet & Oyun',
    thumbnail: null,
    username: username,
    url: `https://kick.com/${username}`
  };
  const payload = createKickLiveEmbed(testData);
  if (config.kick.pingRole) {
    payload.content = `${config.kick.pingRole} (Test Duyurusu)`;
  }
  await channel.send(payload);
  logger.info('Test Kick live announcement sent to Discord.');
  return true;
}

module.exports = {
  start,
  stop,
  checkKickStream,
  sendTestAnnouncement
};

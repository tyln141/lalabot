const fs = require('fs');
const path = require('path');
const config = require('../config/config');
const createLogger = require('../utils/logger');

const logger = createLogger('database');
const dbPath = config.database.filePath;

// Ensure database directory exists
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Default in-memory state
let dbData = {
  announcedIds: {
    youtube_video: [],
    youtube_live: [],
    kick_live: []
  }
};

/**
 * Loads the database from the JSON file on disk.
 */
function load() {
  try {
    if (fs.existsSync(dbPath)) {
      const content = fs.readFileSync(dbPath, 'utf8');
      dbData = JSON.parse(content);
      
      // Enforce correct schema structure
      if (!dbData.announcedIds) {
        dbData.announcedIds = { youtube_video: [], youtube_live: [], kick_live: [] };
      }
      if (!dbData.announcedIds.youtube_video) dbData.announcedIds.youtube_video = [];
      if (!dbData.announcedIds.youtube_live) dbData.announcedIds.youtube_live = [];
      if (!dbData.announcedIds.kick_live) dbData.announcedIds.kick_live = [];
      if (!dbData.schedules) dbData.schedules = [];
      if (!dbData.giveawayParticipants) dbData.giveawayParticipants = {};
      if (!dbData.analytics) {
        dbData.analytics = {
          totalClicks: 0,
          platformCounts: { kick: 0, youtube: 0, general: 0, giveaway: 0 }
        };
      }
      if (!dbData.analytics.platformCounts) {
        dbData.analytics.platformCounts = { kick: 0, youtube: 0, general: 0, giveaway: 0 };
      }
      
      logger.info('Database loaded successfully.');
    } else {
      logger.info('Database file not found. Creating a new one.');
      save(); // Save default state to create the file
    }
  } catch (error) {
    logger.error('Failed to load database. Resetting to default state in memory.', error);
  }
}

/**
 * Saves the database to disk using a safe write-and-rename pattern
 * to prevent corruption in case of unexpected bot shutdown.
 */
function save() {
  const tempPath = `${dbPath}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(dbData, null, 2), 'utf8');
    fs.renameSync(tempPath, dbPath);
  } catch (error) {
    logger.error('Failed to write database to file.', error);
    // Cleanup temporary file if it was left behind
    if (fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch (unlinkErr) {
        // Ignore unlink errors
      }
    }
  }
}

/**
 * Checks if a specific ID has been announced.
 * @param {string} type - Platform type ('youtube_video', 'youtube_live', or 'kick_live')
 * @param {string} id - The unique content ID
 * @returns {boolean} True if the ID has already been announced, false otherwise
 */
function isAnnounced(type, id) {
  load(); // ensure disk changes are reflected
  if (!dbData.announcedIds[type]) {
    return false;
  }
  return dbData.announcedIds[type].includes(id);
}

/**
 * Checks if a category is empty (first run).
 * @param {string} type - Platform type ('youtube_video', 'youtube_live', or 'kick_live')
 * @returns {boolean} True if no items recorded yet
 */
function isFirstRun(type) {
  load();
  return !dbData.announcedIds[type] || dbData.announcedIds[type].length === 0;
}

/**
 * Adds an ID to the announced list and saves changes.
 * Keeps the historical record capped at the last 100 entries to prevent infinite growth.
 * @param {string} type - Platform type ('youtube_video', 'youtube_live', or 'kick_live')
 * @param {string} id - The unique content ID
 * @returns {boolean} True if successfully added, false if already exists
 */
function addAnnounced(type, id) {
  load();
  if (!dbData.announcedIds[type]) {
    dbData.announcedIds[type] = [];
  }
  
  if (!dbData.announcedIds[type].includes(id)) {
    dbData.announcedIds[type].push(id);
    
    // Capped at 100 items per category to manage file size
    if (dbData.announcedIds[type].length > 100) {
      dbData.announcedIds[type].shift();
    }
    
    save();
    return true;
  }
  return false;
}

/**
 * Removes an ID from announced list.
 */
function removeAnnounced(type, id) {
  load();
  if (dbData.announcedIds[type]) {
    const idx = dbData.announcedIds[type].indexOf(id);
    if (idx !== -1) {
      dbData.announcedIds[type].splice(idx, 1);
      save();
      return true;
    }
  }
  return false;
}

/**
 * Clears all announced IDs for a category.
 */
function clearAnnounced(type) {
  load();
  if (dbData.announcedIds[type]) {
    dbData.announcedIds[type] = [];
    save();
    return true;
  }
  return false;
}

/**
 * Retrieves all scheduled announcements.
 * @returns {Array} Array of schedule objects
 */
function getSchedules() {
  load();
  return dbData.schedules || [];
}

/**
 * Adds a new scheduled announcement.
 * @param {object} scheduleObj - Schedule data
 */
function addSchedule(scheduleObj) {
  load();
  if (!dbData.schedules) dbData.schedules = [];
  dbData.schedules.push(scheduleObj);
  save();
  return scheduleObj;
}

/**
 * Updates status of a schedule.
 * @param {string} id - Schedule ID
 * @param {string} status - New status ('sent' | 'cancelled' | 'pending')
 */
function updateScheduleStatus(id, status) {
  load();
  if (!dbData.schedules) return false;
  const target = dbData.schedules.find(s => s.id === id);
  if (target) {
    target.status = status;
    save();
    return true;
  }
  return false;
}

/**
 * Updates an entire schedule record with new fields.
 * @param {string} id - Schedule ID
 * @param {object} fields - Updated fields
 */
function updateSchedule(id, fields) {
  load();
  if (!dbData.schedules) return false;
  const index = dbData.schedules.findIndex(s => s.id === id);
  if (index !== -1) {
    dbData.schedules[index] = { ...dbData.schedules[index], ...fields };
    save();
    return dbData.schedules[index];
  }
  return false;
}

/**
 * Updates sent message metadata (messageId, channelId) for a schedule.
 * @param {string} id - Schedule ID
 * @param {string} messageId - Discord Message ID
 * @param {string} channelId - Discord Channel ID
 */
function updateScheduleSentMeta(id, messageId, channelId) {
  load();
  if (!dbData.schedules) return false;
  const target = dbData.schedules.find(s => s.id === id);
  if (target) {
    target.messageId = messageId;
    target.sentChannelId = channelId;
    target.status = 'sent';
    save();
    return true;
  }
  return false;
}

/**
 * Deletes a schedule by ID.
 * @param {string} id - Schedule ID
 */
function deleteSchedule(id) {
  load();
  if (!dbData.schedules) return false;
  const initialLen = dbData.schedules.length;
  dbData.schedules = dbData.schedules.filter(s => s.id !== id);
  if (dbData.schedules.length !== initialLen) {
    save();
    return true;
  }
  return false;
}

/**
 * Retrieves analytics data.
 * @returns {object} Analytics data
 */
function getAnalytics() {
  load();
  if (!dbData.analytics) {
    dbData.analytics = { totalClicks: 0, platformCounts: { kick: 0, youtube: 0, general: 0 } };
  }
  return dbData.analytics;
}

/**
 * Increments click count for link clicks.
 */
function recordClick() {
  load();
  if (!dbData.analytics) {
    dbData.analytics = { totalClicks: 0, platformCounts: { kick: 0, youtube: 0, general: 0 } };
  }
  dbData.analytics.totalClicks = (dbData.analytics.totalClicks || 0) + 1;
  save();
  return dbData.analytics.totalClicks;
}

/**
 * Increments platform announcement count.
 * @param {string} platform - Platform name ('kick', 'youtube', 'general')
 */
function recordAnnouncement(platform) {
  load();
  if (!dbData.analytics) {
    dbData.analytics = { totalClicks: 0, platformCounts: { kick: 0, youtube: 0, general: 0 } };
  }
  if (!dbData.analytics.platformCounts) {
    dbData.analytics.platformCounts = { kick: 0, youtube: 0, general: 0 };
  }
  const key = platform || 'kick';
  dbData.analytics.platformCounts[key] = (dbData.analytics.platformCounts[key] || 0) + 1;
  save();
  return dbData.analytics.platformCounts;
}

/**
 * Adds a user as a giveaway participant.
 * @param {string} scheduleId - Schedule/Giveaway ID
 * @param {string} userId - User ID
 */
function addGiveawayParticipant(scheduleId, userId) {
  load();
  if (!dbData.giveawayParticipants) dbData.giveawayParticipants = {};
  if (!dbData.giveawayParticipants[scheduleId]) {
    dbData.giveawayParticipants[scheduleId] = [];
  }
  const list = dbData.giveawayParticipants[scheduleId];
  if (list.includes(userId)) {
    return { success: false, reason: 'already_joined', count: list.length };
  }
  list.push(userId);
  save();
  return { success: true, count: list.length };
}

/**
 * Gets all participants of a giveaway.
 * @param {string} scheduleId - Schedule/Giveaway ID
 */
function getGiveawayParticipants(scheduleId) {
  load();
  if (!dbData.giveawayParticipants) return [];
  return dbData.giveawayParticipants[scheduleId] || [];
}

/**
 * Randomly selects a winner from giveaway participants.
 * @param {string} scheduleId - Schedule/Giveaway ID
 */
function pickGiveawayWinner(scheduleId) {
  load();
  const list = getGiveawayParticipants(scheduleId);
  if (!list || list.length === 0) return null;
  const randomIndex = Math.floor(Math.random() * list.length);
  return list[randomIndex];
}

// Load database immediately
load();

module.exports = {
  isAnnounced,
  isFirstRun,
  addAnnounced,
  removeAnnounced,
  clearAnnounced,
  getSchedules,
  addSchedule,
  updateSchedule,
  updateScheduleSentMeta,
  updateScheduleStatus,
  deleteSchedule,
  getAnalytics,
  recordClick,
  recordAnnouncement,
  addGiveawayParticipant,
  getGiveawayParticipants,
  pickGiveawayWinner
};


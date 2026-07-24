require('dotenv').config();
const path = require('path');

module.exports = {
  discord: {
    token: process.env.DISCORD_TOKEN,
    applicationId: process.env.APPLICATION_ID || null,
    guildId: process.env.GUILD_ID || null,
    liveChannelId: process.env.DISCORD_LIVE_CHANNEL_ID || null,
    videoChannelId: process.env.DISCORD_VIDEO_CHANNEL_ID || null,
    giveawayChannelId: process.env.DISCORD_GIVEAWAY_CHANNEL_ID || null,
  },
  youtube: {
    apiKey: process.env.YOUTUBE_API_KEY,
    channelId: process.env.YOUTUBE_CHANNEL_ID || 'UCAR0XLg0vX-QOU5oFYPap2Q',
    checkInterval: parseInt(process.env.YOUTUBE_CHECK_INTERVAL_MS, 10) || 60000, // default 1 minute
    livePingRole: process.env.YOUTUBE_LIVE_PING_ROLE || '',
    videoPingRole: process.env.YOUTUBE_VIDEO_PING_ROLE || '',
    embedColor: process.env.YOUTUBE_EMBED_COLOR || '#FF0000',
  },
  kick: {
    username: (process.env.KICK_USERNAME || 'playlever').trim(),
    checkInterval: parseInt(process.env.KICK_CHECK_INTERVAL_MS, 10) || 60000, // default 1 minute
    pingRole: process.env.KICK_PING_ROLE || '',
    embedColor: process.env.KICK_EMBED_COLOR || '#53FC18',
  },
  database: {
    // Resolve absolute path for database file to ensure robustness
    filePath: process.env.DB_FILE_PATH 
      ? path.resolve(process.env.DB_FILE_PATH) 
      : path.join(__dirname, '../database/db.json'),
  }
};

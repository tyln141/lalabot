const { Events } = require('discord.js');
const youtubeService = require('../services/youtube/youtubeService');
const kickService = require('../services/kick/kickService');
const scheduleService = require('../services/schedule/scheduleService');
const dashboardServer = require('../dashboard/server');
const createLogger = require('../utils/logger');

const logger = createLogger('discord');

module.exports = {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    logger.info(`Ready! Logged in as ${client.user.tag}`);
    
    // Log available channels for convenience
    client.guilds.cache.forEach(guild => {
      logger.info(`Guild: ${guild.name} (${guild.id})`);
      guild.channels.cache.forEach(channel => {
        if (channel.isTextBased()) {
          logger.info(` -> Text Channel: #${channel.name} (${channel.id})`);
        }
      });
    });

    // Start the automation announcement services
    youtubeService.start(client);
    kickService.start(client);
    scheduleService.start(client);
    dashboardServer.start(client);
  },
};

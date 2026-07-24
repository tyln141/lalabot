const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../../config/config');
const db = require('../../database/db');
const createLogger = require('../../utils/logger');

const logger = createLogger('schedule');

let clientInstance = null;
let intervalTimer = null;

/**
 * Builds a custom scheduled announcement embed.
 * @param {object} item - Schedule item
 */
function createScheduleEmbed(item) {
  const platform = item.platform || 'kick';

  let footerText = 'LeverPlay • Kick Live';
  let footerIcon = 'https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/kick.png';
  let defaultColor = '#53FC18';

  if (platform === 'youtube') {
    footerText = 'LeverPlay • YouTube';
    footerIcon = 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Youtube_logo.png';
    defaultColor = '#FF0000';
  } else if (platform === 'giveaway' || item.channelType === 'giveaway') {
    footerText = 'LeverPlay • Gemi Çekilişleri 🎁';
    footerIcon = 'https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/gift.png';
    defaultColor = '#FFD700';
  } else if (platform === 'general') {
    footerText = 'LeverPlay • Duyuru Sistemi';
    footerIcon = clientInstance?.user?.displayAvatarURL() || 'https://cdn.discordapp.com/embed/avatars/0.png';
    defaultColor = '#5865F2';
  }

  let description = item.content || '';
  const targetTime = item.streamTime || item.scheduledAt;
  if (item.enableCountdown && targetTime) {
    const unixSec = Math.floor(new Date(targetTime).getTime() / 1000);
    description += `\n\n⏳ **Yayın / Etkinlik Başlangıcı:** <t:${unixSec}:F>\n⏰ **Kalan Süre:** <t:${unixSec}:R>`;
  }

  const isGiveaway = (platform === 'giveaway' || item.channelType === 'giveaway');
  if (isGiveaway) {
    const participants = db.getGiveawayParticipants(item.id);
    description += `\n\n👥 **Katılımcı Sayısı:** ${participants.length} Kişi\n🎁 **Katılmak için aşağıdaki butona bas!**`;
  }

  const embed = new EmbedBuilder()
    .setColor(item.color || defaultColor)
    .setTitle(item.title || (isGiveaway ? '🎁 GEMİ ÇEKİLİŞİ DUYURUSU' : '📢 Özel Duyuru'))
    .setDescription(description);

  if (item.imageUrl) {
    embed.setImage(item.imageUrl);
  }

  embed.setFooter({
    text: footerText,
    iconURL: footerIcon
  })
  .setTimestamp();

  const components = [];
  const actionRow = new ActionRowBuilder();

  if (isGiveaway) {
    const joinButton = new ButtonBuilder()
      .setCustomId(`join_giveaway_${item.id}`)
      .setLabel('🎉 Çekilişe Katıl')
      .setStyle(ButtonStyle.Success);
    actionRow.addComponents(joinButton);
  }

  if (item.buttonUrl && item.buttonText) {
    const linkButton = new ButtonBuilder()
      .setLabel(item.buttonText)
      .setURL(item.buttonUrl)
      .setStyle(ButtonStyle.Link);
    actionRow.addComponents(linkButton);
  }

  if (actionRow.components.length > 0) {
    components.push(actionRow);
  }

  return { embeds: [embed], components };
}

/**
 * Resolves target Discord channel for a schedule item.
 * @param {object} item - Schedule item
 */
async function resolveChannel(item) {
  if (!clientInstance) return null;

  let channelId = item.customChannelId;
  if (!channelId) {
    if (item.channelType === 'video') {
      channelId = config.discord.videoChannelId;
    } else if (item.channelType === 'giveaway') {
      channelId = config.discord.giveawayChannelId;
    } else {
      channelId = config.discord.liveChannelId;
    }
  }

  if (channelId) {
    try {
      let channel = clientInstance.channels.cache.get(channelId);
      if (!channel) {
        channel = await clientInstance.channels.fetch(channelId);
      }
      if (channel) return channel;
    } catch (err) {
      logger.warn(`Failed to fetch channel by ID ${channelId}, trying channel name search...`);
    }
  }

  // Fallback: Dynamic name search across all guilds
  for (const guild of clientInstance.guilds.cache.values()) {
    const found = guild.channels.cache.find(c => {
      if (!c.isTextBased()) return false;
      const name = c.name.toLowerCase();
      if (item.channelType === 'giveaway' || item.platform === 'giveaway') {
        return name.includes('çekiliş') || name.includes('cekilis');
      }
      if (item.channelType === 'video' || item.platform === 'youtube') {
        return name.includes('video');
      }
      return name.includes('gemi-duyuruları') || name.includes('duyuru');
    });
    if (found) return found;
  }

  return null;
}

/**
 * Sends a scheduled announcement immediately.
 * @param {object} item - Schedule item
 */
async function dispatchAnnouncement(item) {
  const channel = await resolveChannel(item);
  if (!channel) {
    logger.error(`Cannot send scheduled announcement [${item.id}]: Channel not found or resolved.`);
    return false;
  }

  const payload = createScheduleEmbed(item);
  if (item.pingRole) {
    payload.content = item.pingRole;
  }

  try {
    const sentMsg = await channel.send(payload);
    db.updateScheduleSentMeta(item.id, sentMsg.id, channel.id);
    db.recordAnnouncement(item.platform || 'kick');
    logger.info(`Successfully dispatched scheduled announcement [${item.id}]: "${item.title}" (Msg ID: ${sentMsg.id})`);
    return true;
  } catch (err) {
    logger.error(`Failed to send scheduled announcement [${item.id}]`, err);
    return false;
  }
}

/**
 * Edits an already sent announcement message on Discord.
 * @param {object} item - Schedule item
 */
async function editSentAnnouncement(item) {
  const channel = await resolveChannel(item);
  if (!channel) {
    logger.error(`Cannot edit announcement [${item.id}]: Channel not found.`);
    return false;
  }

  let messageId = item.messageId;

  // Fallback: If messageId is missing, search recent channel messages for matching bot embed
  if (!messageId) {
    try {
      const recent = await channel.messages.fetch({ limit: 30 });
      const found = recent.find(m => 
        m.author.id === clientInstance.user.id && 
        m.embeds && m.embeds.length > 0 && 
        (m.embeds[0].title === item.title || m.embeds[0].description === item.content)
      );
      if (found) {
        messageId = found.id;
        db.updateScheduleSentMeta(item.id, messageId, channel.id);
        logger.info(`Resolved missing messageId [${messageId}] for announcement [${item.id}] via channel search.`);
      }
    } catch (searchErr) {
      logger.error(`Failed channel search for announcement [${item.id}]`, searchErr);
    }
  }

  if (!messageId) {
    logger.warn(`Cannot edit announcement [${item.id}]: Discord message not found in recent channel messages.`);
    return false;
  }

  try {
    const message = await channel.messages.fetch(messageId);
    if (!message) {
      logger.error(`Cannot edit announcement [${item.id}]: Discord message ${messageId} not found.`);
      return false;
    }

    const payload = createScheduleEmbed(item);
    if (item.pingRole) {
      payload.content = item.pingRole;
    }

    await message.edit(payload);
    logger.info(`Successfully edited Discord announcement message [${item.id}] (Msg ID: ${messageId})`);
    return true;
  } catch (err) {
    logger.error(`Failed to edit Discord announcement message [${item.id}]`, err);
    return false;
  }
}

/**
 * Checks for due schedules and dispatches them.
 */
async function checkSchedules() {
  const schedules = db.getSchedules();
  const now = new Date();

  for (const item of schedules) {
    if (item.status === 'pending') {
      const scheduledTime = new Date(item.scheduledAt);
      if (scheduledTime <= now) {
        logger.info(`Scheduled announcement [${item.id}] is due. Dispatching...`);
        await dispatchAnnouncement(item);
      }
    }
  }
}

/**
 * Starts the schedule service poller.
 * @param {object} client - Discord client
 */
function start(client) {
  if (intervalTimer) return;
  clientInstance = client;
  logger.info('Starting Schedule Service poller...');

  // Check every 20 seconds
  checkSchedules();
  intervalTimer = setInterval(checkSchedules, 20000);
}

/**
 * Stops the schedule service poller.
 */
function stop() {
  if (intervalTimer) {
    clearInterval(intervalTimer);
    intervalTimer = null;
    logger.info('Schedule Service poller stopped.');
  }
}

module.exports = {
  start,
  stop,
  dispatchAnnouncement,
  editSentAnnouncement
};

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config/config');

/**
 * Builds Kick Live Stream Announcement Embed and Button.
 * @param {object} stream - Object containing stream details (title, game, thumbnail, username)
 * @returns {object} Message payload containing embeds and components
 */
function createKickLiveEmbed(stream) {
  const embed = new EmbedBuilder()
    .setColor('#53FC18')
    .setTitle('🚀 LeverPlay canlı yayında!')
    .setURL(stream.url || `https://kick.com/${stream.username}`)
    .setDescription(
      `🛰️ **Yeni bir keşif başladı. Kaptan köşkünde yerin hazır!**\n\n` +
      `🎮 **Oyun:**\n${stream.game || 'Belirtilmemiş'}\n\n` +
      `📝 **Başlık:**\n${stream.title || 'Başlık Belirtilmemiş'}\n\n` +
      `🌌 **Canlı yayına katıl:**\n${stream.url || `https://kick.com/${stream.username}`}`
    )
    .setFooter({ 
      text: 'LeverPlay • Kick Live', 
      iconURL: 'https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/kick.png' 
    })
    .setTimestamp();

  if (stream.thumbnail) {
    embed.setImage(stream.thumbnail);
  }

  const button = new ButtonBuilder()
    .setLabel('🎮 Yayına Git')
    .setURL(stream.url || `https://kick.com/${stream.username}`)
    .setStyle(ButtonStyle.Link);

  const row = new ActionRowBuilder().addComponents(button);

  return { embeds: [embed], components: [row] };
}

/**
 * Builds YouTube Live Stream Announcement Embed and Button.
 * @param {object} stream - Object containing stream details (id, title, game, thumbnail, startedAt)
 * @returns {object} Message payload containing embeds and components
 */
function createYoutubeLiveEmbed(stream) {
  const streamUrl = `https://www.youtube.com/watch?v=${stream.id}`;
  const embed = new EmbedBuilder()
    .setColor('#FF0000')
    .setTitle('🔴 LeverPlay YouTube\'da canlı!')
    .setURL(streamUrl)
    .setDescription(
      `🪐 **Yeni bir hikâye başlıyor. Kozmik derinliklere yolculuk zamanı!**\n\n` +
      `🎮 **Oyun:**\n${stream.game || 'Belirtilmemiş'}\n\n` +
      `📝 **Başlık:**\n${stream.title || 'Başlık Belirtilmemiş'}\n\n` +
      `🌠 **İzlemek için:**\n${streamUrl}`
    )
    .setImage(stream.thumbnail)
    .setFooter({ 
      text: 'LeverPlay • YouTube Live', 
      iconURL: 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Youtube_logo.png' 
    })
    .setTimestamp(stream.startedAt ? new Date(stream.startedAt) : new Date());

  const button = new ButtonBuilder()
    .setLabel('🔴 Canlı Yayına Git')
    .setURL(streamUrl)
    .setStyle(ButtonStyle.Link);

  const row = new ActionRowBuilder().addComponents(button);

  return { embeds: [embed], components: [row] };
}

/**
 * Builds YouTube Video Upload Announcement Embed and Button.
 * @param {object} video - Object containing video details (id, title, game, thumbnail, publishedAt)
 * @returns {object} Message payload containing embeds and components
 */
function createYoutubeVideoEmbed(video) {
  const videoUrl = `https://www.youtube.com/watch?v=${video.id}`;
  const embed = new EmbedBuilder()
    .setColor('#CC0000')
    .setTitle('📺 Yeni video yayında!')
    .setURL(videoUrl)
    .setDescription(
      `🛸 **LeverPlay arşivine yeni bir kayıt eklendi. Sistemler aktif.**\n\n` +
      `🎮 **Oyun:**\n${video.game || 'Belirtilmemiş'}\n\n` +
      `📝 **Video:**\n${video.title || 'Video Belirtilmemiş'}\n\n` +
      `☄️ **İzlemek için:**\n${videoUrl}`
    )
    .setImage(video.thumbnail)
    .setFooter({ 
      text: 'LeverPlay • YouTube', 
      iconURL: 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Youtube_logo.png' 
    })
    .setTimestamp(video.publishedAt ? new Date(video.publishedAt) : new Date());

  const button = new ButtonBuilder()
    .setLabel('📺 Videoyu İzle')
    .setURL(videoUrl)
    .setStyle(ButtonStyle.Link);

  const row = new ActionRowBuilder().addComponents(button);

  return { embeds: [embed], components: [row] };
}

module.exports = {
  createKickLiveEmbed,
  createYoutubeLiveEmbed,
  createYoutubeVideoEmbed
};

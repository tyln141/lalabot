const { Events } = require('discord.js');
const db = require('../database/db');
const scheduleService = require('../services/schedule/scheduleService');
const createLogger = require('../utils/logger');

const logger = createLogger('discord');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    if (!interaction.isButton()) return;

    const customId = interaction.customId;
    if (customId.startsWith('join_giveaway_')) {
      const scheduleId = customId.replace('join_giveaway_', '');
      const userId = interaction.user.id;

      const result = db.addGiveawayParticipant(scheduleId, userId);
      if (!result.success) {
        return interaction.reply({
          content: `⚠️ Zaten bu çekilişe katıldınız! Bol şans dileriz! 🎁`,
          ephemeral: true
        });
      }

      logger.info(`User ${interaction.user.tag} (${userId}) joined giveaway [${scheduleId}]. Total participants: ${result.count}`);

      // Respond immediately to the user
      await interaction.reply({
        content: `🎉 Tebrikler <@${userId}>! **Gemi Çekilişi** katılımın başarıyla alındı! (Katılımcı Sıran: #${result.count}) 🚀`,
        ephemeral: true
      });

      // Update the live message embed to reflect updated participant count
      try {
        const schedules = db.getSchedules();
        const item = schedules.find(s => s.id === scheduleId);
        if (item) {
          const payload = scheduleService.createScheduleEmbed(item);
          if (item.pingRole) payload.content = item.pingRole;
          await interaction.message.edit(payload);
        }
      } catch (editErr) {
        logger.error(`Failed to update live giveaway embed count for [${scheduleId}]`, editErr);
      }
    }
  }
};

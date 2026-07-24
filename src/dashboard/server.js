const express = require('express');
const path = require('path');
const config = require('../config/config');
const db = require('../database/db');
const createLogger = require('../utils/logger');
const scheduleService = require('../services/schedule/scheduleService');

const logger = createLogger('dashboard');

let clientInstance = null;
let serverInstance = null;

/**
 * Initializes Express Dashboard server.
 * @param {object} client - Discord Client
 * @param {number} [port=3000] - Server Port
 */
function start(client, port = process.env.PORT || 3000) {
  if (serverInstance) return;
  clientInstance = client;

  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  // GET /api/status - Returns bot status and configuration details
  app.get('/api/status', (req, res) => {
    const isReady = !!clientInstance && clientInstance.isReady();
    res.json({
      success: true,
      bot: {
        tag: isReady ? clientInstance.user.tag : 'Bağlı Değil',
        avatar: isReady ? clientInstance.user.displayAvatarURL() : null,
        guilds: isReady ? clientInstance.guilds.cache.size : 0,
        uptime: isReady ? process.uptime() : 0
      },
      channels: {
        liveChannelId: config.discord.liveChannelId || null,
        videoChannelId: config.discord.videoChannelId || null
      },
      kick: {
        username: config.kick.username
      },
      youtube: {
        channelId: config.youtube.channelId
      }
    });
  });

  // GET /api/analytics - Get full analytics & statistics
  app.get('/api/analytics', (req, res) => {
    const analytics = db.getAnalytics();
    const schedules = db.getSchedules();
    res.json({
      success: true,
      analytics,
      schedules
    });
  });

  // GET /api/r - Track link click and redirect
  app.get('/api/r', (req, res) => {
    db.recordClick();
    const targetUrl = req.query.to || 'https://kick.com/playlever';
    res.redirect(targetUrl);
  });

  // GET /api/schedules - Get all scheduled items
  app.get('/api/schedules', (req, res) => {
    const schedules = db.getSchedules();
    res.json({ success: true, schedules });
  });

  // POST /api/schedules - Create a new schedule
  app.post('/api/schedules', (req, res) => {
    const {
      title,
      content,
      platform,
      channelType,
      customChannelId,
      scheduledAt,
      streamTime,
      pingRole,
      imageUrl,
      color,
      buttonText,
      buttonUrl,
      enableCountdown
    } = req.body;

    if (!title || !content || !scheduledAt) {
      return res.status(400).json({ success: false, error: 'Başlık, içerik ve tarih/saat gereklidir.' });
    }

    const newSchedule = {
      id: `sch_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title,
      content,
      platform: platform || 'kick',
      channelType: channelType || 'live',
      customChannelId: customChannelId || null,
      scheduledAt: new Date(scheduledAt).toISOString(),
      streamTime: streamTime ? new Date(streamTime).toISOString() : new Date(scheduledAt).toISOString(),
      pingRole: pingRole || null,
      imageUrl: imageUrl || null,
      color: color || '#53FC18',
      buttonText: buttonText || null,
      buttonUrl: buttonUrl || null,
      enableCountdown: Boolean(enableCountdown),
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    db.addSchedule(newSchedule);
    logger.info(`New schedule created via dashboard: "${title}" for ${newSchedule.scheduledAt}`);
    res.json({ success: true, schedule: newSchedule });
  });

  // POST /api/schedules/:id/dispatch - Instantly send a scheduled item
  app.post('/api/schedules/:id/dispatch', async (req, res) => {
    const { id } = req.params;
    const schedules = db.getSchedules();
    const target = schedules.find(s => s.id === id);

    if (!target) {
      return res.status(404).json({ success: false, error: 'Duyuru bulunamadı.' });
    }

    const dispatched = await scheduleService.dispatchAnnouncement(target);
    if (dispatched) {
      res.json({ success: true, message: 'Duyuru anında gönderildi!' });
    } else {
      res.status(500).json({ success: false, error: 'Duyuru gönderilirken hata oluştu.' });
    }
  });

  // PUT /api/schedules/:id - Edit a pending or sent schedule
  app.put('/api/schedules/:id', async (req, res) => {
    const { id } = req.params;
    const {
      title,
      content,
      platform,
      channelType,
      customChannelId,
      scheduledAt,
      streamTime,
      pingRole,
      imageUrl,
      color,
      buttonText,
      buttonUrl,
      enableCountdown
    } = req.body;

    const schedules = db.getSchedules();
    const target = schedules.find(s => s.id === id);

    if (!target) {
      return res.status(404).json({ success: false, error: 'Düzenlenecek duyuru bulunamadı.' });
    }

    const updatedFields = {
      title: title || target.title,
      content: content || target.content,
      platform: platform || target.platform || 'kick',
      channelType: channelType || target.channelType || 'live',
      customChannelId: customChannelId !== undefined ? customChannelId : target.customChannelId,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : target.scheduledAt,
      streamTime: streamTime ? new Date(streamTime).toISOString() : target.streamTime,
      pingRole: pingRole !== undefined ? pingRole : target.pingRole,
      imageUrl: imageUrl !== undefined ? imageUrl : target.imageUrl,
      color: color || target.color || '#53FC18',
      buttonText: buttonText !== undefined ? buttonText : target.buttonText,
      buttonUrl: buttonUrl !== undefined ? buttonUrl : target.buttonUrl,
      enableCountdown: enableCountdown !== undefined ? Boolean(enableCountdown) : Boolean(target.enableCountdown)
    };

    const updatedSchedule = db.updateSchedule(id, updatedFields);

    // If already sent, edit the actual message on Discord too!
    if (target.status === 'sent') {
      const editSuccess = await scheduleService.editSentAnnouncement(updatedSchedule);
      if (editSuccess) {
        return res.json({ success: true, message: 'Discord üzerindeki mesaj ve veritabanı başarıyla güncellendi!' });
      } else {
        return res.status(500).json({ success: false, error: 'Veritabanı güncellendi ancak Discord mesajı düzenlenemedi.' });
      }
    }

    res.json({ success: true, message: 'Zamanlanmış duyuru başarıyla güncellendi!' });
  });

  // POST /api/schedules/:id/pick-winner - Randomly pick a giveaway winner
  app.post('/api/schedules/:id/pick-winner', async (req, res) => {
    const { id } = req.params;
    const winnerId = db.pickGiveawayWinner(id);

    if (!winnerId) {
      return res.status(400).json({ success: false, error: 'Bu çekilişe henüz kimse katılmadı.' });
    }

    const schedules = db.getSchedules();
    const target = schedules.find(s => s.id === id);
    const channel = await scheduleService.resolveChannel(target || { channelType: 'giveaway' });

    if (channel) {
      const { EmbedBuilder } = require('discord.js');
      const winnerEmbed = new EmbedBuilder()
        .setColor('#FFD700')
        .setTitle('🎉 GEMİ ÇEKİLİŞİ SONUÇLANDI!')
        .setDescription(
          `🏆 **Tebrikler <@${winnerId}>!**\n\n` +
          `🎁 **Gemi Çekilişini Kazandın!**\n` +
          `📌 *Duyuru:* ${target ? target.title : 'Gemi Çekilişi'}\n\n` +
          `✉️ Lütfen ödülünüzü almak için sunucu yetkililerimizle iletişime geçin!`
        )
        .setFooter({ text: 'LeverPlay • Çekiliş Sistemi', iconURL: 'https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/gift.png' })
        .setTimestamp();

      await channel.send({ content: `🎉 Tebrikler <@${winnerId}>!`, embeds: [winnerEmbed] });
    }

    db.updateScheduleStatus(id, 'ended');
    logger.info(`Giveaway [${id}] winner picked: User ID ${winnerId}`);
    res.json({ success: true, winnerId, message: `Kazanan açıklandı!` });
  });

  // DELETE /api/schedules/:id - Cancel/Delete schedule
  app.delete('/api/schedules/:id', (req, res) => {
    const { id } = req.params;
    const removed = db.deleteSchedule(id);
    if (removed) {
      logger.info(`Schedule deleted via dashboard: [${id}]`);
      res.json({ success: true });
    } else {
      res.status(404).json({ success: false, error: 'Silinecek duyuru bulunamadı.' });
    }
  });

  // POST /api/announce-now - Send instant announcement
  app.post('/api/announce-now', async (req, res) => {
    const {
      title,
      content,
      platform,
      channelType,
      customChannelId,
      streamTime,
      pingRole,
      imageUrl,
      color,
      buttonText,
      buttonUrl,
      enableCountdown
    } = req.body;

    if (!title || !content) {
      return res.status(400).json({ success: false, error: 'Başlık ve içerik gereklidir.' });
    }

    const instantItem = {
      id: `inst_${Date.now()}`,
      title,
      content,
      platform: platform || 'kick',
      channelType: channelType || 'live',
      customChannelId: customChannelId || null,
      pingRole: pingRole || null,
      imageUrl: imageUrl || null,
      color: color || '#53FC18',
      buttonText: buttonText || null,
      buttonUrl: buttonUrl || null,
      enableCountdown: Boolean(enableCountdown),
      scheduledAt: new Date().toISOString(),
      streamTime: streamTime ? new Date(streamTime).toISOString() : new Date().toISOString(),
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    db.addSchedule(instantItem);
    const dispatched = await scheduleService.dispatchAnnouncement(instantItem);
    if (dispatched) {
      res.json({ success: true, message: 'Anlık duyuru başarıyla gönderildi!' });
    } else {
      res.status(500).json({ success: false, error: 'Duyuru gönderilirken bir hata oluştu.' });
    }
  });

  // POST /api/test-live - Sends a test live stream announcement to Discord
  app.post('/api/test-live', async (req, res) => {
    const kickService = require('../services/kick/kickService');
    const youtubeService = require('../services/youtube/youtubeService');
    const platform = req.body.platform || 'kick';

    let success = false;
    if (platform === 'youtube') {
      success = await youtubeService.sendTestAnnouncement();
    } else {
      success = await kickService.sendTestAnnouncement();
    }

    if (success) {
      res.json({ success: true, message: `${platform.toUpperCase()} test yayın duyurusu Discord'a gönderildi!` });
    } else {
      res.status(500).json({ success: false, error: 'Test duyurusu gönderilemedi. Discord kanal izinlerini ve .env ayarlarını kontrol edin.' });
    }
  });

  // POST /api/check-live - Forces an immediate check for Kick & YouTube live streams
  app.post('/api/check-live', async (req, res) => {
    const kickService = require('../services/kick/kickService');
    const youtubeService = require('../services/youtube/youtubeService');

    kickService.checkKickStream();
    youtubeService.checkCycle();

    res.json({ success: true, message: 'Canlı yayın kontrolleri anında başlatıldı!' });
  });

  serverInstance = app.listen(port, () => {
    logger.info(`🌐 Dashboard Web Server is live at http://localhost:${port}`);
  });
}

/**
 * Stops Express Dashboard server.
 */
function stop() {
  if (serverInstance) {
    serverInstance.close();
    serverInstance = null;
    logger.info('Dashboard Web Server stopped.');
  }
}

module.exports = {
  start,
  stop
};

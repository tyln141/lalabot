const axios = require('axios');
const config = require('../../config/config');
const db = require('../../database/db');
const createLogger = require('../../utils/logger');
const { createYoutubeVideoEmbed, createYoutubeLiveEmbed } = require('../../embeds/embedTemplates');

const logger = createLogger('youtube');

let uploadsPlaylistId = null;
let clientInstance = null;
let checkIntervalTimer = null;

/**
 * Parses an ISO 8601 duration string (e.g. PT1H2M30S) into a readable format (e.g. 1:02:30 or 5:02)
 * @param {string} durationStr - ISO 8601 duration string
 * @returns {string} Readable duration string
 */
function parseISO8601Duration(durationStr) {
  const regex = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/;
  const matches = durationStr.match(regex);
  if (!matches) return '';
  
  const hours = parseInt(matches[1] || 0, 10);
  const minutes = parseInt(matches[2] || 0, 10);
  const seconds = parseInt(matches[3] || 0, 10);
  
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/**
 * Resolves the uploads playlist ID for the configured channel.
 */
async function resolveUploadsPlaylistId() {
  if (uploadsPlaylistId) return uploadsPlaylistId;
  
  logger.info(`Resolving uploads playlist ID for YouTube Channel: ${config.youtube.channelId}`);
  try {
    const url = 'https://www.googleapis.com/youtube/v3/channels';
    const response = await axios.get(url, {
      params: {
        id: config.youtube.channelId,
        part: 'contentDetails',
        key: config.youtube.apiKey
      }
    });

    if (response.data.items && response.data.items.length > 0) {
      uploadsPlaylistId = response.data.items[0].contentDetails.relatedPlaylists.uploads;
      logger.info(`Resolved uploads playlist ID: ${uploadsPlaylistId}`);
      return uploadsPlaylistId;
    } else {
      // Fallback: Use standard UU rule
      uploadsPlaylistId = config.youtube.channelId.replace(/^UC/, 'UU');
      logger.warn(`Channel contentDetails not found. Falling back to UU rule: ${uploadsPlaylistId}`);
      return uploadsPlaylistId;
    }
  } catch (error) {
    // Fallback: Use standard UU rule
    uploadsPlaylistId = config.youtube.channelId.replace(/^UC/, 'UU');
    if (error.response && error.response.data && error.response.data.error) {
      logger.error(`Error resolving channel details: ${JSON.stringify(error.response.data.error)}. Falling back to UU rule: ${uploadsPlaylistId}`);
    } else {
      logger.error(`Error resolving channel details. Falling back to UU rule: ${uploadsPlaylistId}`, error);
    }
    return uploadsPlaylistId;
  }
}

const { detectGameName } = require('../../utils/gameDetector');

/**
 * Fetches video durations and game details (tags/category) for a list of video IDs.
 * @param {string[]} videoIds - Array of YouTube Video IDs
 * @returns {Promise<object>} Map of video ID to details object { duration, game }
 */
async function fetchVideoDetails(videoIds) {
  if (videoIds.length === 0) return {};
  try {
    const url = 'https://www.googleapis.com/youtube/v3/videos';
    const response = await axios.get(url, {
      params: {
        id: videoIds.join(','),
        part: 'contentDetails,snippet',
        key: config.youtube.apiKey
      }
    });

    const detailsMap = {};
    if (response.data.items) {
      for (const item of response.data.items) {
        const duration = parseISO8601Duration(item.contentDetails.duration);
        const snippet = item.snippet || {};
        let rawCategory = 'Oyun';
        if (snippet.categoryId === '1') rawCategory = 'Film & Animasyon';
        else if (snippet.categoryId === '22') rawCategory = 'Günlük Yaşam';
        else if (snippet.categoryId === '15') rawCategory = 'Evcil Hayvanlar';

        const game = detectGameName(snippet.title, snippet.tags, rawCategory);
        detailsMap[item.id] = { duration, game };
      }
    }
    return detailsMap;
  } catch (error) {
    logger.error(`Error fetching video details for IDs [${videoIds.join(', ')}]`, error);
    return {};
  }
}

/**
 * Resolves the Discord text channel for announcements.
 * @param {string} type - Announcement type ('live' or 'video')
 */
async function getAnnouncementChannel(type) {
  if (!clientInstance) return null;
  const channelId = type === 'live' ? config.discord.liveChannelId : config.discord.videoChannelId;
  if (!channelId) {
    logger.error(`Announcement Channel ID for type "${type}" is not configured in .env file!`);
    return null;
  }

  let channel = clientInstance.channels.cache.get(channelId);
  if (!channel) {
    try {
      channel = await clientInstance.channels.fetch(channelId);
    } catch (err) {
      logger.error(`Failed to fetch announcement channel with ID ${channelId} (type "${type}")`, err);
      return null;
    }
  }
  return channel;
}

/**
 * Checks for new YouTube video uploads.
 */
async function checkVideos() {
  try {
    const playlistId = await resolveUploadsPlaylistId();
    logger.info('Checking YouTube video uploads...');
    
    const url = 'https://www.googleapis.com/youtube/v3/playlistItems';
    const response = await axios.get(url, {
      params: {
        playlistId: playlistId,
        part: 'snippet',
        maxResults: 5,
        key: config.youtube.apiKey
      }
    });

    const items = response.data.items || [];
    if (items.length === 0) {
      logger.info('No videos found in the uploads playlist.');
      return;
    }

    // Filter out already announced videos to find new ones
    const newVideos = [];
    for (const item of items) {
      const videoId = item.snippet.resourceId.videoId;
      if (!db.isAnnounced('youtube_video', videoId)) {
        newVideos.push(item);
      }
    }

    if (newVideos.length === 0) {
      logger.info('No new YouTube video uploads detected.');
      return;
    }

    logger.info(`Detected ${newVideos.length} new video(s). Fetching details and sending announcements...`);
    const newVideoIds = newVideos.map(v => v.snippet.resourceId.videoId);
    const detailsMap = await fetchVideoDetails(newVideoIds);
    const announcementChannel = await getAnnouncementChannel('video');

    if (!announcementChannel) {
      logger.error('Cannot post announcements: Discord channel not found.');
      return;
    }

    // Process videos in reverse chronological order (oldest new video first)
    for (let i = newVideos.length - 1; i >= 0; i--) {
      const item = newVideos[i];
      const videoId = item.snippet.resourceId.videoId;
      const snippet = item.snippet;

      // Immediately mark as announced to prevent race condition duplicates across cycles
      db.addAnnounced('youtube_video', videoId);

      const gameName = detailsMap[videoId] 
        ? detailsMap[videoId].game 
        : detectGameName(snippet.title, snippet.tags, 'Oyun');

      const videoData = {
        id: videoId,
        title: snippet.title,
        thumbnail: snippet.thumbnails.high ? snippet.thumbnails.high.url : snippet.thumbnails.medium.url,
        publishedAt: snippet.publishedAt,
        game: gameName
      };

      const payload = createYoutubeVideoEmbed(videoData);

      // Add ping content if configured
      if (config.youtube.videoPingRole) {
        payload.content = config.youtube.videoPingRole;
      }

      await announcementChannel.send(payload);
      logger.info(`Announced YouTube video: "${videoData.title}" (${videoId})`);
    }
  } catch (error) {
    if (error.response && error.response.data && error.response.data.error) {
      logger.error(`Error occurred while checking YouTube videos: ${JSON.stringify(error.response.data.error)}`);
    } else {
      logger.error('Error occurred while checking YouTube videos', error);
    }
  }
}

/**
 * Helper to announce YouTube Live stream.
 */
async function announceYoutubeLive(liveVideoId, title, thumbnailUrl, startedAt, game) {
  if (db.isAnnounced('youtube_live', liveVideoId)) {
    logger.info(`YouTube stream is live but already announced: "${title}" (${liveVideoId})`);
    return;
  }

  const announcementChannel = await getAnnouncementChannel('live');
  if (!announcementChannel) {
    logger.error('Cannot post live announcement: Discord channel not found.');
    return;
  }

  const streamData = {
    id: liveVideoId,
    title: title,
    thumbnail: thumbnailUrl,
    startedAt: startedAt,
    game: game || 'Gaming'
  };

  const payload = createYoutubeLiveEmbed(streamData);
  if (config.youtube.livePingRole) {
    payload.content = config.youtube.livePingRole;
  }

  await announcementChannel.send(payload);
  db.addAnnounced('youtube_live', liveVideoId);
  logger.info(`Announced YouTube Live stream: "${streamData.title}" (${liveVideoId})`);
}

/**
 * Web redirect fallback check for YouTube Live.
 */
async function checkLiveStreamFallback() {
  logger.info('Running YouTube live check web page fallback...');
  const channelId = config.youtube.channelId;
  const url = `https://www.youtube.com/channel/${channelId}/live`;
  
  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7'
      },
      timeout: 15000
    });

    const html = response.data;
    const finalUrl = response.request.res.responseUrl || '';
    
    // Check if channel is live using multiple HTML indicators
    const isLive = finalUrl.includes('/watch') ||
                   html.includes('"isLive":true') ||
                   html.includes('"isLiveBroadcast":true') ||
                   html.includes('"style":"LIVE"') ||
                   html.includes('"label":"LIVE"');
    
    if (!isLive) {
      logger.info('YouTube channel is offline (via web fallback check).');
      return;
    }

    let videoId = null;
    const videoIdMatch = html.match(/"liveStreamabilityRenderer":\s*\{\s*"videoId":\s*"([^"]+)"/) ||
                         html.match(/"videoDetails":\s*\{\s*"videoId":\s*"([^"]+)".*?"isLive":true/) ||
                         html.match(/href="\/watch\?v=([^"&]+)".*?"label":"LIVE"/) ||
                         html.match(/"canonicalBaseUrl":"\/watch\?v=([^"]+)"/) ||
                         finalUrl.match(/(?:watch\?v=|watch\/)([^&\s?]+)/);

    if (videoIdMatch) {
      videoId = videoIdMatch[1];
    }

    if (!videoId) {
      logger.warn(`Web fallback indicated live stream, but failed to extract video ID from HTML/URL.`);
      return;
    }

    const titleMatch = html.match(/<title>(.*?)<\/title>/);
    let title = titleMatch ? titleMatch[1] : 'LeverPlay Canlı Yayını';
    title = title.replace(/\s*-\s*YouTube$/, '');

    const gameMatch = html.match(/"gameTitle":\s*\{\s*"simpleText":\s*"([^"]+)"\s*\}/) ||
                      html.match(/\\\"gameTitle\\\":\s*\{\s*\\\"simpleText\\\":\s*\\\"([^\\\"]+)\\\"\s*\}/);
    const game = gameMatch ? gameMatch[1] : 'Gaming';

    const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
    const startedAt = new Date().toISOString();

    await announceYoutubeLive(videoId, title, thumbnailUrl, startedAt, game);
  } catch (error) {
    logger.error('YouTube live check web fallback failed', error);
  }
}

/**
 * Checks for active YouTube live streams.
 */
async function checkLiveStream() {
  try {
    logger.info('Checking YouTube live stream status...');
    try {
      const url = 'https://www.googleapis.com/youtube/v3/search';
      const response = await axios.get(url, {
        params: {
          channelId: config.youtube.channelId,
          type: 'video',
          eventType: 'live',
          part: 'snippet',
          key: config.youtube.apiKey
        }
      });

      const items = response.data.items || [];
      if (items.length === 0) {
        logger.info('YouTube channel is currently offline (via API).');
        return;
      }

      const liveItem = items[0];
      const liveVideoId = liveItem.id.videoId;

      const thumbnailUrl = liveItem.snippet.thumbnails.high 
        ? liveItem.snippet.thumbnails.high.url 
        : liveItem.snippet.thumbnails.medium.url;

      const details = await fetchVideoDetails([liveVideoId]);
      const game = details[liveVideoId] ? details[liveVideoId].game : 'Gaming';

      await announceYoutubeLive(
        liveVideoId, 
        liveItem.snippet.title, 
        thumbnailUrl, 
        liveItem.snippet.publishedAt,
        game
      );
    } catch (apiError) {
      if (apiError.response && apiError.response.data && apiError.response.data.error) {
        logger.warn(`YouTube Live API check failed (${JSON.stringify(apiError.response.data.error)}). Trying web redirect fallback...`);
      } else {
        logger.warn(`YouTube Live API check failed: ${apiError.message}. Trying web redirect fallback...`);
      }
      await checkLiveStreamFallback();
    }
  } catch (error) {
    logger.error('Error occurred while checking YouTube live status', error);
  }
}

/**
 * Executes a full YouTube check cycle.
 */
async function checkCycle() {
  await checkVideos();
  await checkLiveStream();
}

/**
 * Initializes and starts the YouTube Poller.
 * @param {object} client - Discord Client Instance
 */
function start(client) {
  if (checkIntervalTimer) {
    logger.warn('YouTube Service is already running.');
    return;
  }
  
  clientInstance = client;
  logger.info('Starting YouTube Service poller...');
  
  // Run first check immediately, then periodically
  checkCycle();
  
  checkIntervalTimer = setInterval(checkCycle, config.youtube.checkInterval);
}

/**
 * Stops the YouTube Poller.
 */
function stop() {
  if (checkIntervalTimer) {
    clearInterval(checkIntervalTimer);
    checkIntervalTimer = null;
    logger.info('YouTube Service poller stopped.');
  }
}

/**
 * Sends a test YouTube live stream announcement to Discord.
 */
async function sendTestAnnouncement() {
  const channel = await getAnnouncementChannel('live');
  if (!channel) return false;
  const testData = {
    id: 'test_video_id',
    title: '🧪 [TEST] YouTube Canlı Yayın Test Duyurusu!',
    thumbnail: 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Youtube_logo.png',
    startedAt: new Date().toISOString(),
    game: 'Sohbet & Oyun'
  };
  const payload = createYoutubeLiveEmbed(testData);
  if (config.youtube.livePingRole) {
    payload.content = `${config.youtube.livePingRole} (Test Duyurusu)`;
  }
  await channel.send(payload);
  logger.info('Test YouTube live announcement sent to Discord.');
  return true;
}

module.exports = {
  start,
  stop,
  checkCycle,
  sendTestAnnouncement
};

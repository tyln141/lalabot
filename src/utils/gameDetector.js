/**
 * Utility to extract clean game names from titles, tags, and categories.
 */

const KNOWN_GAMES = [
  { keywords: ['hell let loose', 'hellletloose', 'hll'], name: 'Hell Let Loose' },
  { keywords: ['black mesa', 'blackmesa'], name: 'Black Mesa' },
  { keywords: ['project zomboid', 'projectzomboid', 'zomboid'], name: 'Project Zomboid' },
  { keywords: ['half life', 'half-life', 'halflife'], name: 'Half-Life' },
  { keywords: ['counter strike', 'counter-strike', 'cs2', 'csgo', 'cs:go'], name: 'Counter-Strike 2' },
  { keywords: ['arma 3', 'arma3', 'arma'], name: 'Arma 3' },
  { keywords: ['squad'], name: 'Squad' },
  { keywords: ['tarkov', 'escape from tarkov'], name: 'Escape from Tarkov' },
  { keywords: ['rust'], name: 'Rust' },
  { keywords: ['dayz'], name: 'DayZ' },
  { keywords: ['gta', 'grand theft auto'], name: 'GTA V' },
  { keywords: ['euro truck', 'ets2', 'ets 2'], name: 'Euro Truck Simulator 2' },
  { keywords: ['valorant'], name: 'Valorant' },
  { keywords: ['minecraft'], name: 'Minecraft' },
  { keywords: ['cyberpunk'], name: 'Cyberpunk 2077' },
  { keywords: ['elden ring'], name: 'Elden Ring' },
  { keywords: ['ready or not'], name: 'Ready or Not' },
  { keywords: ['sea of thieves'], name: 'Sea of Thieves' },
  { keywords: ['rainbow six', 'r6', 'siege'], name: 'Tom Clancy\'s Rainbow Six Siege' },
  { keywords: ['battlefield'], name: 'Battlefield' },
  { keywords: ['call of duty', 'cod', 'warzone'], name: 'Call of Duty: Warzone' },
  { keywords: ['apex legends', 'apex'], name: 'Apex Legends' },
  { keywords: ['league of legends', 'lol'], name: 'League of Legends' },
  { keywords: ['dota'], name: 'Dota 2' },
  { keywords: ['fortnite'], name: 'Fortnite' }
];

// Noise words to strip from tags or title snippets
const NOISE_WORDS_REGEX = /(#|\b)(shorts|short|leverplay|youtube|longformvideo|longvideo|turkishregiment|türkçe|oynanış|gameplay|final|bölüm|part|live|video|stream)\b/gi;

/**
 * Detects game name from title, tags, and raw fallback category.
 * @param {string} title - Video or stream title
 * @param {string[]} [tags] - Optional tags array
 * @param {string} [fallbackCategory] - Default category name (e.g., 'Gaming')
 * @returns {string} Clean game name
 */
function detectGameName(title = '', tags = [], fallbackCategory = 'Oyun') {
  const combinedText = `${title} ${(tags || []).join(' ')}`.toLowerCase();

  // 1. Check against known game list
  for (const game of KNOWN_GAMES) {
    for (const kw of game.keywords) {
      // Check word boundary or substring match
      const regex = new RegExp(`\\b${kw.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
      if (regex.test(combinedText) || combinedText.includes(kw)) {
        return game.name;
      }
    }
  }

  // 2. Title Pipe Pattern (| Game Name) e.g., "Ölümle Dans! | Project Zomboid #shorts"
  if (title.includes('|')) {
    const parts = title.split('|');
    let candidate = parts[parts.length - 1].trim();
    candidate = candidate.replace(/#\w+/g, '').replace(/shorts/gi, '').trim();
    if (candidate.length > 2) {
      return candidate;
    }
  }

  // 3. Extract from tags if available
  if (tags && Array.isArray(tags) && tags.length > 0) {
    for (const rawTag of tags) {
      let tag = rawTag.replace(/^#/, '').trim();
      tag = tag.replace(NOISE_WORDS_REGEX, '').trim();
      // Remove numbers at end e.g. #9, #10
      tag = tag.replace(/#?\d+$/g, '').trim();
      if (tag.length > 2 && !/^(leverplay|youtube|live|video|57th)$/i.test(tag)) {
        // Capitalize words cleanly
        return tag.replace(/\b\w/g, c => c.toUpperCase());
      }
    }
  }

  // 4. Fallback
  if (!fallbackCategory || fallbackCategory === 'Gaming') {
    return 'Oyun';
  }
  return fallbackCategory;
}

module.exports = {
  detectGameName
};

document.addEventListener('DOMContentLoaded', () => {
  initDefaults();
  fetchStatus();
  loadSchedules();
  loadAnalytics();
  bindFormEvents();
});

// Set default datetime picker values
function initDefaults() {
  const now = new Date();
  const scheduledTime = new Date(now.getTime() + 60 * 60000);
  const isoScheduled = new Date(scheduledTime.getTime() - (scheduledTime.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
  
  const streamDate = new Date(now);
  streamDate.setHours(20, 0, 0, 0);
  if (streamDate <= now) {
    streamDate.setTime(now.getTime() + 2 * 60 * 60000);
  }
  const isoStream = new Date(streamDate.getTime() - (streamDate.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);

  const scheduledInput = document.getElementById('scheduledAt');
  if (scheduledInput) scheduledInput.value = isoScheduled;

  const streamInput = document.getElementById('streamTime');
  if (streamInput) streamInput.value = isoStream;
}

// Fetch bot & service status
async function fetchStatus() {
  try {
    const res = await fetch('/api/status');
    const data = await res.json();
    if (data.success) {
      document.getElementById('botName').innerText = data.bot.tag || 'Bağlı Değil';
      document.getElementById('previewBotName').innerText = data.bot.tag ? data.bot.tag.split('#')[0] : 'LalaBot';
      if (data.bot.avatar) {
        document.getElementById('previewBotAvatar').src = data.bot.avatar;
      }
      document.getElementById('botGuilds').innerText = `${data.bot.guilds} Sunucu`;
      document.getElementById('statKick').innerText = data.kick.username || 'playlever';

      const dot = document.getElementById('botStatusDot');
      if (data.bot.tag && data.bot.tag !== 'Bağlı Değil') {
        dot.classList.add('online');
      } else {
        dot.classList.remove('online');
      }
    }
  } catch (err) {
    console.error('Failed to fetch status:', err);
  }
}

// Live Discord Preview Sync
function bindFormEvents() {
  const platformSelect = document.getElementById('platform');
  const titleInput = document.getElementById('title');
  const contentInput = document.getElementById('content');
  const colorInput = document.getElementById('color');
  const pingSelect = document.getElementById('pingRole');
  const imageInput = document.getElementById('imageUrl');
  const buttonTextInput = document.getElementById('buttonText');
  const buttonUrlInput = document.getElementById('buttonUrl');
  const countdownCheckbox = document.getElementById('enableCountdown');
  const streamTimeInput = document.getElementById('streamTime');
  const scheduledAtInput = document.getElementById('scheduledAt');

  function updatePreview() {
    // Platform Footer Branding
    const platformVal = platformSelect.value;
    const footerIcon = document.getElementById('previewFooterIcon');
    const footerText = document.getElementById('previewFooterText');

    if (platformVal === 'kick') {
      footerIcon.src = 'https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/kick.png';
      footerText.innerText = 'LeverPlay • Kick Live';
    } else if (platformVal === 'giveaway') {
      footerIcon.src = 'https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/gift.png';
      footerText.innerText = 'LeverPlay • Gemi Çekilişleri 🎁';
    } else if (platformVal === 'youtube') {
      footerIcon.src = 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Youtube_logo.png';
      footerText.innerText = 'LeverPlay • YouTube';
    } else {
      footerIcon.src = document.getElementById('previewBotAvatar').src || 'https://cdn.discordapp.com/embed/avatars/0.png';
      footerText.innerText = 'LeverPlay • Duyuru Sistemi';
    }

    // Title
    document.getElementById('previewEmbedTitle').innerText = titleInput.value.trim() || '🚀 Duyuru Başlığı';
    
    // Content
    let descText = contentInput.value.trim() || 'Duyuru içeriğiniz burada canlı olarak görüntülenecek...';
    if (countdownCheckbox && countdownCheckbox.checked) {
      const targetTimeVal = (streamTimeInput && streamTimeInput.value) ? streamTimeInput.value : (scheduledAtInput ? scheduledAtInput.value : null);
      let targetStr = 'Bugün 20:00';
      if (targetTimeVal) {
        const d = new Date(targetTimeVal);
        targetStr = d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      }
      descText += `\n\n⏳ **Yayın / Etkinlik Başlangıcı:** ${targetStr}\n⏰ **Kalan Süre:** (Discord'da Canlı Geri Sayar)`;
    }
    document.getElementById('previewEmbedDesc').innerText = descText;
    
    // Color
    document.getElementById('previewEmbed').style.borderLeftColor = colorInput.value || '#53FC18';
    
    // Ping
    const pingVal = pingSelect.value;
    const pingEl = document.getElementById('previewPing');
    if (pingVal) {
      pingEl.innerText = pingVal;
      pingEl.style.display = 'inline-block';
    } else {
      pingEl.style.display = 'none';
    }

    // Image
    const imgUrl = imageInput.value.trim();
    const imgWrapper = document.getElementById('previewEmbedImageWrapper');
    const imgEl = document.getElementById('previewEmbedImage');
    if (imgUrl) {
      imgEl.src = imgUrl;
      imgWrapper.style.display = 'block';
    } else {
      imgWrapper.style.display = 'none';
    }

    // Button
    const btnText = buttonTextInput.value.trim();
    const btnWrapper = document.getElementById('previewButtons');
    const btnEl = document.getElementById('previewBtn');
    if (btnText) {
      btnEl.innerHTML = `${escapeHtml(btnText)} <i class="fa-solid fa-arrow-up-right-from-square"></i>`;
      btnWrapper.style.display = 'block';
    } else {
      btnWrapper.style.display = 'none';
    }
  }

  platformSelect.addEventListener('change', () => {
    const val = platformSelect.value;
    const channelTypeSelect = document.getElementById('channelType');
    if (val === 'kick') {
      colorInput.value = '#53FC18';
      if (channelTypeSelect) channelTypeSelect.value = 'live';
    } else if (val === 'giveaway') {
      colorInput.value = '#FFD700';
      if (channelTypeSelect) channelTypeSelect.value = 'giveaway';
    } else if (val === 'youtube') {
      colorInput.value = '#FF0000';
      if (channelTypeSelect) channelTypeSelect.value = 'video';
    } else if (val === 'general') {
      colorInput.value = '#5865F2';
    }
    updatePreview();
  });

  titleInput.addEventListener('input', updatePreview);
  contentInput.addEventListener('input', updatePreview);
  colorInput.addEventListener('input', updatePreview);
  pingSelect.addEventListener('change', updatePreview);
  imageInput.addEventListener('input', updatePreview);
  buttonTextInput.addEventListener('input', updatePreview);
  buttonUrlInput.addEventListener('input', updatePreview);
  if (countdownCheckbox) countdownCheckbox.addEventListener('change', updatePreview);
  if (streamTimeInput) streamTimeInput.addEventListener('input', updatePreview);
  if (scheduledAtInput) scheduledAtInput.addEventListener('input', updatePreview);

  // Form Submit Handler (Schedule)
  const form = document.getElementById('announcementForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createAnnouncement(false);
  });

  // Instant Send Button Handler
  document.getElementById('btnInstantSend').addEventListener('click', async () => {
    if (confirm('Bu duyuruyu zamanlamadan ŞİMDİ göndermek istediğinize emin misiniz?')) {
      await createAnnouncement(true);
    }
  });
}

let editingId = null;
window.allSchedules = [];

// Create announcement API call (Handles both Create & Edit)
async function createAnnouncement(isInstant = false) {
  const platform = document.getElementById('platform').value;
  const title = document.getElementById('title').value.trim();
  const content = document.getElementById('content').value.trim();
  const channelType = document.getElementById('channelType').value;
  const pingRole = document.getElementById('pingRole').value;
  const scheduledAt = document.getElementById('scheduledAt').value;
  const streamTime = document.getElementById('streamTime') ? document.getElementById('streamTime').value : null;
  const color = document.getElementById('color').value;
  const imageUrl = document.getElementById('imageUrl').value.trim();
  const buttonText = document.getElementById('buttonText').value.trim();
  const buttonUrl = document.getElementById('buttonUrl').value.trim();
  const enableCountdown = document.getElementById('enableCountdown') ? document.getElementById('enableCountdown').checked : true;

  if (!title || !content) {
    alert('Lütfen başlık ve içerik alanlarını doldurun.');
    return;
  }

  const payload = {
    platform,
    title,
    content,
    channelType,
    pingRole,
    scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString(),
    streamTime: streamTime ? new Date(streamTime).toISOString() : (scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString()),
    color,
    imageUrl: imageUrl || null,
    buttonText: buttonText || null,
    buttonUrl: buttonUrl || null,
    enableCountdown
  };

  try {
    let endpoint = isInstant ? '/api/announce-now' : '/api/schedules';
    let method = 'POST';

    if (!isInstant && editingId) {
      endpoint = `/api/schedules/${editingId}`;
      method = 'PUT';
    }

    const res = await fetch(endpoint, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      const msg = editingId 
        ? (data.message || 'Duyuru ve Discord mesajı başarıyla güncellendi! ✏️')
        : (isInstant ? 'Duyuru anında gönderildi! 🚀' : 'Duyuru başarıyla zamanlandı! ⏰');
      alert(msg);
      
      resetForm();
      loadSchedules();
      loadAnalytics();
    } else {
      alert(`Hata: ${data.error || 'İşlem başarısız.'}`);
    }
  } catch (err) {
    alert('Sunucu ile iletişim kurulurken hata oluştu.');
    console.error(err);
  }
}

function resetForm() {
  editingId = null;
  document.getElementById('title').value = '';
  document.getElementById('content').value = '';
  document.getElementById('imageUrl').value = '';
  document.getElementById('buttonText').value = '🎮 Yayına Katıl';
  document.getElementById('buttonUrl').value = 'https://kick.com/playlever';
  if (document.getElementById('enableCountdown')) document.getElementById('enableCountdown').checked = true;

  const submitBtn = document.querySelector('#announcementForm button[type="submit"]');
  if (submitBtn) {
    submitBtn.innerHTML = `<i class="fa-solid fa-calendar-check"></i> Zamanla & Kaydet`;
  }
}

// Edit schedule handler
function editSchedule(id) {
  const item = window.allSchedules.find(s => s.id === id);
  if (!item) return;

  editingId = id;
  document.getElementById('title').value = item.title || '';
  document.getElementById('content').value = item.content || '';
  document.getElementById('platform').value = item.platform || 'kick';
  document.getElementById('channelType').value = item.channelType || 'live';
  document.getElementById('pingRole').value = item.pingRole || '';
  document.getElementById('color').value = item.color || '#53FC18';
  document.getElementById('imageUrl').value = item.imageUrl || '';
  document.getElementById('buttonText').value = item.buttonText || '';
  document.getElementById('buttonUrl').value = item.buttonUrl || '';
  if (document.getElementById('enableCountdown')) {
    document.getElementById('enableCountdown').checked = Boolean(item.enableCountdown);
  }

  if (item.scheduledAt) {
    const localDate = new Date(new Date(item.scheduledAt).getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
    document.getElementById('scheduledAt').value = localDate;
  }

  const submitBtn = document.querySelector('#announcementForm button[type="submit"]');
  if (submitBtn) {
    submitBtn.innerHTML = item.status === 'sent' 
      ? `<i class="fa-solid fa-pen-to-square"></i> Discord Mesajını Düzenle & Güncelle`
      : `<i class="fa-solid fa-floppy-disk"></i> Değişiklikleri Kaydet`;
  }

  // Scroll smoothly to form
  document.getElementById('schedule-section').scrollIntoView({ behavior: 'smooth' });
}

// Fetch analytics data
async function loadAnalytics() {
  try {
    const res = await fetch('/api/analytics');
    const data = await res.json();
    if (!data.success) return;

    const analytics = data.analytics || {};
    const platformCounts = analytics.platformCounts || { kick: 0, youtube: 0, general: 0 };
    const totalClicks = analytics.totalClicks || 0;

    document.getElementById('statClicks').innerText = totalClicks;
    document.getElementById('analyticsTotalClicks').innerText = totalClicks;

    const kickCount = platformCounts.kick || 0;
    const youtubeCount = platformCounts.youtube || 0;
    const generalCount = platformCounts.general || 0;
    const totalPlatform = kickCount + youtubeCount + generalCount || 1;

    document.getElementById('analyticsKickCount').innerText = `${kickCount} duyuru`;
    document.getElementById('analyticsYoutubeCount').innerText = `${youtubeCount} duyuru`;
    document.getElementById('analyticsGeneralCount').innerText = `${generalCount} duyuru`;

    document.getElementById('analyticsKickBar').style.width = `${Math.round((kickCount / totalPlatform) * 100)}%`;
    document.getElementById('analyticsYoutubeBar').style.width = `${Math.round((youtubeCount / totalPlatform) * 100)}%`;
    document.getElementById('analyticsGeneralBar').style.width = `${Math.round((generalCount / totalPlatform) * 100)}%`;
  } catch (err) {
    console.error('Failed to load analytics:', err);
  }
}

// Load and render schedule list
async function loadSchedules() {
  try {
    const res = await fetch('/api/schedules');
    const data = await res.json();
    if (!data.success) return;

    const schedules = data.schedules || [];
    window.allSchedules = schedules;
    const tbody = document.getElementById('schedulesTableBody');
    
    // Update Stat Cards
    const pendingCount = schedules.filter(s => s.status === 'pending').length;
    const sentCount = schedules.filter(s => s.status === 'sent').length;
    document.getElementById('statPending').innerText = pendingCount;
    document.getElementById('statSent').innerText = sentCount;

    if (schedules.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Henüz kayıtlı zamanlanmış duyuru bulunmuyor.</td></tr>`;
      return;
    }

    // Sort: Pending first, then by scheduledAt
    schedules.sort((a, b) => new Date(b.createdAt || b.scheduledAt) - new Date(a.createdAt || a.scheduledAt));

    tbody.innerHTML = schedules.map(item => {
      const dateFormatted = new Date(item.scheduledAt).toLocaleString('tr-TR', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
      const badgeClass = item.status === 'pending' ? 'badge-pending' : 'badge-sent';
      const statusText = item.status === 'pending' ? 'Bekliyor' : 'Gönderildi';
      const channelText = item.channelType === 'live' ? '📣 #gemi-duyuruları' : (item.channelType === 'video' ? '🎥 #video-paylaşımları' : (item.channelType === 'giveaway' ? '🎁 #gemi-çekilişleri' : 'Özel'));

      return `
        <tr>
          <td><strong>${escapeHtml(item.title)}</strong></td>
          <td>${channelText}</td>
          <td>${dateFormatted}</td>
          <td><code>${escapeHtml(item.pingRole || 'Yok')}</code></td>
          <td><span class="badge ${badgeClass}">${statusText}</span></td>
          <td>
            <button class="btn btn-secondary btn-sm" onclick="editSchedule('${item.id}')" title="Düzenle"><i class="fa-solid fa-pen"></i></button>
            ${(item.channelType === 'giveaway' || item.platform === 'giveaway') && item.status === 'sent' ? `
              <button class="btn btn-primary btn-sm" onclick="pickWinner('${item.id}')" title="Kazanan Çek"><i class="fa-solid fa-gift"></i> Kazanan Çek</button>
            ` : ''}
            ${item.status === 'pending' ? `
              <button class="btn btn-accent btn-sm" onclick="dispatchNow('${item.id}')" title="Şimdi Gönder"><i class="fa-solid fa-paper-plane"></i></button>
            ` : ''}
            <button class="btn btn-secondary btn-sm" onclick="deleteSchedule('${item.id}')" title="Sil / İptal Et"><i class="fa-solid fa-trash"></i></button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error('Failed to load schedules:', err);
  }
}

// Pick random winner for giveaway
async function pickWinner(id) {
  if (!confirm('Bu çekiliş için rastgele bir KAZANAN seçilsin ve Discord kanalında açıklansın mı?')) return;
  try {
    const res = await fetch(`/api/schedules/${id}/pick-winner`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      alert(`🎉 Çekiliş sonuçlandırıldı! Kazanan kullanıcı Discord kanalında duyuruldu.`);
      loadSchedules();
      loadAnalytics();
    } else {
      alert(`Hata: ${data.error || 'İşlem başarısız.'}`);
    }
  } catch (err) {
    alert('Sunucu ile iletişim kurulurken hata oluştu.');
  }
}

// Dispatch scheduled item immediately
async function dispatchNow(id) {
  if (!confirm('Bu zamanlanmış duyuruyu ŞİMDİ göndermek istediğinize emin misiniz?')) return;
  try {
    const res = await fetch(`/api/schedules/${id}/dispatch`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      alert('Duyuru başarıyla gönderildi!');
      loadSchedules();
    } else {
      alert(`Hata: ${data.error}`);
    }
  } catch (err) {
    alert('İletişim hatası.');
  }
}

// Delete schedule item
async function deleteSchedule(id) {
  if (!confirm('Bu zamanlanmış duyuruyu silmek istediğinize emin misiniz?')) return;
  try {
    const res = await fetch(`/api/schedules/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      loadSchedules();
    } else {
      alert(`Hata: ${data.error}`);
    }
  } catch (err) {
    alert('İletişim hatası.');
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

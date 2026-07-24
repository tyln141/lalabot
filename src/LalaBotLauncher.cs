using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

namespace LalaBot
{
    public class MainForm : Form
    {
        private Button btnStartStop;
        private Button btnTestLive;
        private Button btnCheckNow;
        private Button btnDashboard;
        private Button btnFolder;
        private Button btnEditEnv;
        private CheckBox chkAutoStart;
        private Label lblStatus;
        private TextBox txtLogs;
        private NotifyIcon notifyIcon;
        private ContextMenuStrip trayMenu;

        private Process botProcess = null;
        private string botDirectory;
        private bool isExiting = false;

        public MainForm()
        {
            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            if (File.Exists(Path.Combine(exeDir, "src", "index.js")))
            {
                botDirectory = exeDir;
            }
            else
            {
                botDirectory = @"C:\Users\tayla\OneDrive\Desktop\lalabot";
            }

            InitializeComponent();
            CheckAutoStartStatus();
            AutoStartBot();
        }

        private void InitializeComponent()
        {
            this.Text = "LalaBot Control Panel";
            this.Size = new Size(740, 560);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.FromArgb(30, 30, 35);
            this.ForeColor = Color.White;
            this.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);

            // Title Label
            Label lblTitle = new Label();
            lblTitle.Text = "🤖 LalaBot - Discord & Canlı Yayın Duyuru Botu";
            lblTitle.Font = new Font("Segoe UI", 14f, FontStyle.Bold);
            lblTitle.ForeColor = Color.FromArgb(83, 252, 24);
            lblTitle.Location = new Point(20, 15);
            lblTitle.AutoSize = true;
            this.Controls.Add(lblTitle);

            // Status Label
            lblStatus = new Label();
            lblStatus.Text = "🔴 Durum: Durduruldu";
            lblStatus.Font = new Font("Segoe UI", 11f, FontStyle.Bold);
            lblStatus.ForeColor = Color.IndianRed;
            lblStatus.Location = new Point(22, 48);
            lblStatus.AutoSize = true;
            this.Controls.Add(lblStatus);

            // Row 1 Buttons (Primary Operations)
            btnStartStop = new Button();
            btnStartStop.Text = "▶ Botu Başlat";
            btnStartStop.Location = new Point(20, 80);
            btnStartStop.Size = new Size(130, 35);
            btnStartStop.FlatStyle = FlatStyle.Flat;
            btnStartStop.BackColor = Color.FromArgb(46, 204, 113);
            btnStartStop.ForeColor = Color.White;
            btnStartStop.FlatAppearance.BorderSize = 0;
            btnStartStop.Click += BtnStartStop_Click;
            this.Controls.Add(btnStartStop);

            btnCheckNow = new Button();
            btnCheckNow.Text = "🔄 Şimdi Kontrol Et";
            btnCheckNow.Location = new Point(160, 80);
            btnCheckNow.Size = new Size(140, 35);
            btnCheckNow.FlatStyle = FlatStyle.Flat;
            btnCheckNow.BackColor = Color.FromArgb(52, 152, 219);
            btnCheckNow.ForeColor = Color.White;
            btnCheckNow.FlatAppearance.BorderSize = 0;
            btnCheckNow.Click += BtnCheckNow_Click;
            this.Controls.Add(btnCheckNow);

            btnTestLive = new Button();
            btnTestLive.Text = "🧪 Test Duyurusu At";
            btnTestLive.Location = new Point(310, 80);
            btnTestLive.Size = new Size(145, 35);
            btnTestLive.FlatStyle = FlatStyle.Flat;
            btnTestLive.BackColor = Color.FromArgb(230, 126, 34);
            btnTestLive.ForeColor = Color.White;
            btnTestLive.FlatAppearance.BorderSize = 0;
            btnTestLive.Click += BtnTestLive_Click;
            this.Controls.Add(btnTestLive);

            btnDashboard = new Button();
            btnDashboard.Text = "🌐 Web Panel";
            btnDashboard.Location = new Point(465, 80);
            btnDashboard.Size = new Size(110, 35);
            btnDashboard.FlatStyle = FlatStyle.Flat;
            btnDashboard.BackColor = Color.FromArgb(155, 89, 182);
            btnDashboard.ForeColor = Color.White;
            btnDashboard.FlatAppearance.BorderSize = 0;
            btnDashboard.Click += (s, e) => {
                try { Process.Start("http://localhost:3000"); } catch {}
            };
            this.Controls.Add(btnDashboard);

            // Row 2 Options & Quick Links
            btnEditEnv = new Button();
            btnEditEnv.Text = "⚙️ .env Düzenle";
            btnEditEnv.Location = new Point(585, 80);
            btnEditEnv.Size = new Size(115, 35);
            btnEditEnv.FlatStyle = FlatStyle.Flat;
            btnEditEnv.BackColor = Color.FromArgb(52, 73, 94);
            btnEditEnv.ForeColor = Color.White;
            btnEditEnv.FlatAppearance.BorderSize = 0;
            btnEditEnv.Click += BtnEditEnv_Click;
            this.Controls.Add(btnEditEnv);

            chkAutoStart = new CheckBox();
            chkAutoStart.Text = "🚀 Windows açılışında otomatik başlat";
            chkAutoStart.Location = new Point(22, 122);
            chkAutoStart.AutoSize = true;
            chkAutoStart.ForeColor = Color.FromArgb(200, 200, 200);
            chkAutoStart.CheckedChanged += ChkAutoStart_CheckedChanged;
            this.Controls.Add(chkAutoStart);

            // Log Label
            Label lblLogs = new Label();
            lblLogs.Text = "📋 Canlı Bot Logları & Yayın Durumu:";
            lblLogs.Location = new Point(20, 150);
            lblLogs.AutoSize = true;
            this.Controls.Add(lblLogs);

            // Textbox for Logs
            txtLogs = new TextBox();
            txtLogs.Multiline = true;
            txtLogs.ScrollBars = ScrollBars.Vertical;
            txtLogs.ReadOnly = true;
            txtLogs.Location = new Point(20, 175);
            txtLogs.Size = new Size(680, 320);
            txtLogs.BackColor = Color.FromArgb(18, 18, 22);
            txtLogs.ForeColor = Color.FromArgb(220, 220, 220);
            txtLogs.Font = new Font("Consolas", 9.5f);
            this.Controls.Add(txtLogs);

            // Tray Menu
            trayMenu = new ContextMenuStrip();
            trayMenu.Items.Add("Göster", null, (s, e) => { this.Show(); this.WindowState = FormWindowState.Normal; this.Activate(); });
            trayMenu.Items.Add("Botu Başlat / Durdur", null, BtnStartStop_Click);
            trayMenu.Items.Add("Şimdi Kontrol Et", null, BtnCheckNow_Click);
            trayMenu.Items.Add("Test Duyurusu Gönder", null, BtnTestLive_Click);
            trayMenu.Items.Add("-");
            trayMenu.Items.Add("Tamamen Çıkış Yap", null, (s, e) => {
                isExiting = true;
                StopBot();
                Application.Exit();
            });

            notifyIcon = new NotifyIcon();
            notifyIcon.Text = "LalaBot Control Panel";
            notifyIcon.Icon = SystemIcons.Application;
            notifyIcon.ContextMenuStrip = trayMenu;
            notifyIcon.Visible = true;
            notifyIcon.DoubleClick += (s, e) => { this.Show(); this.WindowState = FormWindowState.Normal; this.Activate(); };

            this.FormClosing += MainForm_FormClosing;
        }

        private void AutoStartBot()
        {
            StartBot();
        }

        private void CheckAutoStartStatus()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Run", false))
                {
                    if (key != null)
                    {
                        object val = key.GetValue("LalaBot");
                        chkAutoStart.Checked = (val != null);
                    }
                }
            }
            catch {}
        }

        private void ChkAutoStart_CheckedChanged(object sender, EventArgs e)
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Run", true))
                {
                    if (key != null)
                    {
                        if (chkAutoStart.Checked)
                        {
                            string exePath = Application.ExecutablePath;
                            key.SetValue("LalaBot", "\"" + exePath + "\"");
                            AppendLog("LalaBot Windows başlangıcına eklendi.\r\n");
                        }
                        else
                        {
                            key.DeleteValue("LalaBot", false);
                            AppendLog("LalaBot Windows başlangıcından kaldırıldı.\r\n");
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                AppendLog("[HATA] Otomatik başlatma ayarı değiştirilemedi: " + ex.Message + "\r\n");
            }
        }

        private void BtnStartStop_Click(object sender, EventArgs e)
        {
            if (botProcess == null || botProcess.HasExited)
            {
                StartBot();
            }
            else
            {
                StopBot();
            }
        }

        private void BtnCheckNow_Click(object sender, EventArgs e)
        {
            if (botProcess == null || botProcess.HasExited)
            {
                AppendLog("Bot çalışmıyor! Önce botu başlatın.\r\n");
                return;
            }

            AppendLog("Canlı yayın kontrolü tetikleniyor...\r\n");
            try
            {
                using (var client = new System.Net.WebClient())
                {
                    client.Headers[System.Net.HttpRequestHeader.ContentType] = "application/json";
                    client.UploadStringAsync(new Uri("http://localhost:3000/api/check-live"), "POST", "");
                }
            }
            catch (Exception ex)
            {
                AppendLog("[HATA] Kontrol tetiklenemedi: " + ex.Message + "\r\n");
            }
        }

        private void BtnTestLive_Click(object sender, EventArgs e)
        {
            if (botProcess == null || botProcess.HasExited)
            {
                AppendLog("Bot çalışmıyor! Önce botu başlatın.\r\n");
                return;
            }

            AppendLog("Kick & YouTube Test duyurusu Discord'a gönderiliyor...\r\n");
            try
            {
                using (var client = new System.Net.WebClient())
                {
                    client.Headers[System.Net.HttpRequestHeader.ContentType] = "application/json";
                    client.UploadStringAsync(new Uri("http://localhost:3000/api/test-live"), "POST", "{\"platform\":\"kick\"}");
                }
            }
            catch (Exception ex)
            {
                AppendLog("[HATA] Test duyurusu atılamadı: " + ex.Message + "\r\n");
            }
        }

        private void StartBot()
        {
            if (botProcess != null && !botProcess.HasExited) return;

            AppendLog("Bot başlatılıyor...\r\n");

            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = "node.exe";
                psi.Arguments = "src/index.js";
                psi.WorkingDirectory = botDirectory;
                psi.UseShellExecute = false;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                psi.CreateNoWindow = true;

                botProcess = new Process();
                botProcess.StartInfo = psi;
                botProcess.OutputDataReceived += (s, args) => { if (args.Data != null) AppendLog(args.Data + "\r\n"); };
                botProcess.ErrorDataReceived += (s, args) => { if (args.Data != null) AppendLog("[HATA] " + args.Data + "\r\n"); };

                botProcess.Start();
                botProcess.BeginOutputReadLine();
                botProcess.BeginErrorReadLine();

                lblStatus.Text = "🟢 Durum: Çalışıyor (1 dk periyotla tarıyor)";
                lblStatus.ForeColor = Color.FromArgb(83, 252, 24);
                btnStartStop.Text = "⏹ Botu Durdur";
                btnStartStop.BackColor = Color.FromArgb(231, 76, 60);

                AppendLog("Bot başarıyla başlatıldı (PID: " + botProcess.Id + "). Yayında olduğunuzda 1 dk içinde Discord'a duyuru atılacaktır.\r\n");
            }
            catch (Exception ex)
            {
                AppendLog("[HATA] Bot başlatılamadı: " + ex.Message + "\r\n");
            }
        }

        private void StopBot()
        {
            if (botProcess != null && !botProcess.HasExited)
            {
                try
                {
                    botProcess.Kill();
                    botProcess.WaitForExit(2000);
                    AppendLog("Bot durduruldu.\r\n");
                }
                catch (Exception ex)
                {
                    AppendLog("[HATA] Durdurma hatası: " + ex.Message + "\r\n");
                }
            }
            botProcess = null;

            lblStatus.Text = "🔴 Durum: Durduruldu";
            lblStatus.ForeColor = Color.IndianRed;
            btnStartStop.Text = "▶ Botu Başlat";
            btnStartStop.BackColor = Color.FromArgb(46, 204, 113);
        }

        private void BtnEditEnv_Click(object sender, EventArgs e)
        {
            string envPath = Path.Combine(botDirectory, ".env");
            if (File.Exists(envPath))
            {
                try { Process.Start("notepad.exe", envPath); } catch {}
            }
            else
            {
                MessageBox.Show(".env dosyası bulunamadı: " + envPath, "Hata", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private void AppendLog(string text)
        {
            if (txtLogs.InvokeRequired)
            {
                txtLogs.Invoke(new Action<string>(AppendLog), text);
                return;
            }
            txtLogs.AppendText(text);
        }

        private void MainForm_FormClosing(object sender, FormClosingEventArgs e)
        {
            if (!isExiting)
            {
                e.Cancel = true;
                this.Hide();
                notifyIcon.ShowBalloonTip(3000, "LalaBot Arka Planda Çalışıyor", "Bot duyuru yapmaya devam ediyor. Açmak için simgeye çift tıklayın.", ToolTipIcon.Info);
            }
            else
            {
                StopBot();
                if (notifyIcon != null)
                {
                    notifyIcon.Visible = false;
                    notifyIcon.Dispose();
                }
            }
        }

        [STAThread]
        public static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }
}

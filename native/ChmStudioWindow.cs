using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ChmStudio
{
    public class MainForm : Form
    {
        private WebView2 webView;
        private Process server;
        private string port;
        private string appDir;
        private bool startedServer;

        public MainForm()
        {
            Log("ctor");
            Text = "Chm Studio";
            Width = 1380;
            Height = 900;
            MinimumSize = new Size(960, 640);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(232, 237, 245);
            AutoScaleMode = AutoScaleMode.Dpi;
            Load += MainForm_Load;
            FormClosing += MainForm_FormClosing;
        }

        private static void Log(string message)
        {
            try
            {
                File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "native-host.log"),
                    DateTime.Now.ToString("HH:mm:ss.fff") + " " + message + "\r\n");
            }
            catch
            {
            }
        }

        private bool IsHealthy(string p)
        {
            try
            {
                using (WebClient wc = new WebClient())
                {
                    wc.Encoding = System.Text.Encoding.UTF8;
                    wc.Proxy = null;
                    string body = wc.DownloadString("http://127.0.0.1:" + p + "/api/health");
                    return body.IndexOf("\"ok\":true", StringComparison.Ordinal) >= 0;
                }
            }
            catch
            {
                return false;
            }
        }

        private bool WaitForServer(string p)
        {
            for (int i = 0; i < 120; i++)
            {
                if (IsHealthy(p)) return true;
                Thread.Sleep(150);
            }
            return false;
        }

        private static string FindWebViewBrowserFolder()
        {
            string configured = Environment.GetEnvironmentVariable("CHM_STUDIO_WEBVIEW_BROWSER");
            if (!String.IsNullOrEmpty(configured) && Directory.Exists(configured)) return configured;
            string[] roots = new string[] {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "EdgeWebView", "Application"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "EdgeWebView", "Application"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "EdgeCore")
            };
            foreach (string root in roots)
            {
                if (!Directory.Exists(root)) continue;
                string[] dirs = Directory.GetDirectories(root);
                Array.Sort(dirs);
                Array.Reverse(dirs);
                foreach (string dir in dirs)
                {
                    if (File.Exists(Path.Combine(dir, "msedgewebview2.exe"))) return dir;
                }
            }
            return null;
        }

        private async void MainForm_Load(object sender, EventArgs e)
        {
            Log("load start");
            appDir = AppDomain.CurrentDomain.BaseDirectory;
            port = Environment.GetEnvironmentVariable("CHM_STUDIO_PORT");
            if (String.IsNullOrEmpty(port)) port = "8787";

            if (!IsHealthy(port))
            {
                Log("server not healthy, starting");
                string serverExe = Path.Combine(appDir, "chm-studio.exe");
                if (!File.Exists(serverExe))
                {
                    MessageBox.Show("找不到 chm-studio.exe，请把它和 ChmStudio.exe 放在同一目录。", "Chm Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    Close();
                    return;
                }
                ProcessStartInfo psi = new ProcessStartInfo(serverExe);
                psi.WorkingDirectory = appDir;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.EnvironmentVariables["CHM_STUDIO_PORT"] = port;
                psi.EnvironmentVariables["CHM_STUDIO_UI"] = "ui/apple";
                server = Process.Start(psi);
                startedServer = true;
            }
            Log("waiting server");

            if (!WaitForServer(port))
            {
                Log("server wait failed");
                MessageBox.Show("本地服务没有启动成功，请检查端口 " + port + " 是否被占用。", "Chm Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
                return;
            }

            webView = new WebView2();
            webView.Dock = DockStyle.Fill;
            Controls.Add(webView);
            try
            {
                Log("creating webview2");
                string userData = Environment.GetEnvironmentVariable("CHM_STUDIO_WEBVIEW_DATA");
                if (String.IsNullOrEmpty(userData))
                {
                    userData = Path.Combine(appDir, ".webview2");
                }
                Directory.CreateDirectory(userData);
                string browserFolder = FindWebViewBrowserFolder();
                Log("browser folder: " + (browserFolder ?? "(default)"));
                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(browserFolder, userData, null);
                await webView.EnsureCoreWebView2Async(env);
                Log("webview2 ready");
                webView.CoreWebView2.NavigationCompleted += async (s, args) =>
                {
                    Log("navigation completed: success=" + args.IsSuccess + " status=" + args.WebErrorStatus);
                    if (!String.IsNullOrEmpty(Environment.GetEnvironmentVariable("CHM_STUDIO_PICKER_TEST")))
                    {
                        await webView.CoreWebView2.ExecuteScriptAsync("window.chrome.webview.postMessage({type:'pickFolder'})");
                    }
                };
                webView.CoreWebView2.WebMessageReceived += (s, args) =>
                {
                    try
                    {
                        string message = args.WebMessageAsJson;
                        Log("web message: " + message);
                        if (message != null && message.IndexOf("\"pickFolder\"", StringComparison.Ordinal) >= 0)
                        {
                            JavaScriptSerializer serializer = new JavaScriptSerializer();
                            string testPath = Environment.GetEnvironmentVariable("CHM_STUDIO_PICKER_TEST");
                            if (!String.IsNullOrEmpty(testPath))
                            {
                                webView.CoreWebView2.PostWebMessageAsJson(serializer.Serialize(new { type = "pickFolderResult", canceled = false, path = testPath }));
                                return;
                            }
                            using (FolderBrowserDialog dialog = new FolderBrowserDialog())
                            {
                                dialog.Description = "选择包目录";
                                dialog.ShowNewFolderButton = true;
                                if (dialog.ShowDialog(this) == DialogResult.OK)
                                {
                                    webView.CoreWebView2.PostWebMessageAsJson(serializer.Serialize(new { type = "pickFolderResult", canceled = false, path = dialog.SelectedPath }));
                                }
                                else
                                {
                                    webView.CoreWebView2.PostWebMessageAsJson(serializer.Serialize(new { type = "pickFolderResult", canceled = true }));
                                }
                            }
                        }
                    }
                    catch (Exception messageError)
                    {
                        Log("web message error: " + messageError);
                    }
                };
                webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
                webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                // Cache-busting query: the CBE static server has no Cache-Control header, and
                // WebView2 may otherwise keep serving a stale UI from its disk cache.
                webView.Source = new Uri("http://127.0.0.1:" + port + "/?v=" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            }
            catch (Exception ex)
            {
                Log("webview error: " + ex.ToString());
                MessageBox.Show("原生窗口初始化失败：\r\n" + ex.Message, "Chm Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }

        private void MainForm_FormClosing(object sender, FormClosingEventArgs e)
        {
            if (startedServer && server != null)
            {
                try
                {
                    if (!server.HasExited) server.Kill();
                }
                catch
                {
                }
            }
        }

        [STAThread]
        public static void Main(string[] args)
        {
            Log("main");
            Application.ThreadException += (s, e) => Log("thread exception: " + e.Exception);
            AppDomain.CurrentDomain.UnhandledException += (s, e) => Log("unhandled: " + e.ExceptionObject);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }
}

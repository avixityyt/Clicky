namespace Loupedeck.ClickyPlugin;

using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

internal sealed class ClickySettingsServer : IDisposable
{
    private const int PreferredPort = 65439;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = false,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    private readonly ClickySettingsService _settingsService;
    private readonly Action<string> _previewAction;
    private readonly Func<ClickyDiagnosticsSnapshot> _diagnosticsFactory;
    private readonly ClickyInputEventStore _inputEventStore;
    private readonly ClickySelectedPointerDeviceService _selectedPointerDeviceService;
    private readonly Func<bool> _isInputHelperRunning;
    private readonly HttpListener _listener = new();
    private readonly CancellationTokenSource _cancellationTokenSource = new();
    private readonly string _sessionToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    private Task? _serverTask;
    private string? _rootUrl;
    private bool _disposed;

    public ClickySettingsServer(
        ClickySettingsService settingsService,
        Action<string> previewAction,
        Func<ClickyDiagnosticsSnapshot> diagnosticsFactory,
        ClickyInputEventStore inputEventStore,
        ClickySelectedPointerDeviceService selectedPointerDeviceService,
        Func<bool> isInputHelperRunning)
    {
        ArgumentNullException.ThrowIfNull(settingsService);
        ArgumentNullException.ThrowIfNull(previewAction);
        ArgumentNullException.ThrowIfNull(diagnosticsFactory);
        ArgumentNullException.ThrowIfNull(inputEventStore);
        ArgumentNullException.ThrowIfNull(selectedPointerDeviceService);
        ArgumentNullException.ThrowIfNull(isInputHelperRunning);
        this._settingsService = settingsService;
        this._previewAction = previewAction;
        this._diagnosticsFactory = diagnosticsFactory;
        this._inputEventStore = inputEventStore;
        this._selectedPointerDeviceService = selectedPointerDeviceService;
        this._isInputHelperRunning = isInputHelperRunning;
    }

    public string RootUrl => this._rootUrl ?? throw new InvalidOperationException("Settings server is not started.");

    public void Start()
    {
        if (this._serverTask != null)
        {
            return;
        }

        var port = FindPort();
        this._rootUrl = $"http://127.0.0.1:{port}/";
        this._listener.Prefixes.Add(this._rootUrl);
        this._listener.Start();

        // Start the local server before opening its same-origin settings page.
        this._serverTask = Task.Run(() => this.RunAsync(this._cancellationTokenSource.Token));
        Logger.Info($"Settings server started at {this._rootUrl}");
    }

    public void OpenBrowser()
    {
        Process.Start(new ProcessStartInfo
        {
            FileName = this.RootUrl,
            UseShellExecute = true,
        });
    }

    public void Dispose()
    {
        if (this._disposed)
        {
            return;
        }

        this._disposed = true;

        try
        {
            this._cancellationTokenSource.Cancel();
            this._listener.Stop();
            this._listener.Close();

            if (this._serverTask != null)
            {
                this._serverTask.Wait(TimeSpan.FromSeconds(2));
            }
        }
        catch (Exception ex)
        {
            Logger.Warning(ex, "Error while stopping the Clicky settings server.");
        }
        finally
        {
            this._cancellationTokenSource.Dispose();
        }
    }

    private async Task RunAsync(CancellationToken cancellationToken)
    {
        try
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                HttpListenerContext? context = null;

                try
                {
                    context = await this._listener.GetContextAsync().ConfigureAwait(false);
                }
                catch (HttpListenerException) when (cancellationToken.IsCancellationRequested || !this._listener.IsListening)
                {
                    break;
                }
                catch (ObjectDisposedException) when (cancellationToken.IsCancellationRequested)
                {
                    break;
                }

                if (context == null)
                {
                    continue;
                }

                _ = Task.Run(() => this.HandleRequestAsync(context), cancellationToken);
            }
        }
        catch (Exception ex)
        {
            Logger.Error(ex, "Settings server failed.");
        }
    }

    private async Task HandleRequestAsync(HttpListenerContext context)
    {
        try
        {
            var path = context.Request.Url?.AbsolutePath ?? "/";
            var hasOrigin = !string.IsNullOrWhiteSpace(context.Request.Headers["Origin"]);
            var isSameOrigin = IsSameOrigin(context.Request.Headers["Origin"]);

            if (!string.Equals(context.Request.UserHostName, new Uri(this.RootUrl).Authority, StringComparison.OrdinalIgnoreCase))
            {
              context.Response.StatusCode = (int)HttpStatusCode.Forbidden;
              return;
            }

            if (context.Request.HttpMethod == "OPTIONS")
            {
                context.Response.StatusCode = hasOrigin && !isSameOrigin
                    ? (int)HttpStatusCode.Forbidden
                    : (int)HttpStatusCode.NoContent;
                return;
            }

            if (hasOrigin && !isSameOrigin)
            {
                context.Response.StatusCode = (int)HttpStatusCode.Forbidden;
                await WriteResponseAsync(context.Response, "text/plain; charset=utf-8", "Origin not allowed").ConfigureAwait(false);
                return;
            }

              if (path.StartsWith("/api/", StringComparison.Ordinal) &&
                !string.Equals(context.Request.Headers["X-Clicky-Token"], this._sessionToken, StringComparison.Ordinal))
              {
                context.Response.StatusCode = (int)HttpStatusCode.Forbidden;
                await WriteResponseAsync(context.Response, "text/plain; charset=utf-8", "Session token required").ConfigureAwait(false);
                return;
              }

            if (context.Request.HttpMethod == "GET" && path == "/")
            {
              var html = Encoding.UTF8.GetString(ReadAsset("settings.html"));
              await WriteResponseAsync(context.Response, "text/html; charset=utf-8", html.Replace("__CLICKY_SESSION_TOKEN__", this._sessionToken, StringComparison.Ordinal)).ConfigureAwait(false);
                return;
            }

            var requestBody = string.Empty;
            if (context.Request.HttpMethod == "POST" && path.StartsWith("/api/", StringComparison.Ordinal) && context.Request.HasEntityBody)
            {
                if (context.Request.ContentLength64 > 16384)
                {
                    context.Response.StatusCode = (int)HttpStatusCode.RequestEntityTooLarge;
                    return;
                }

                if (context.Request.ContentType?.StartsWith("application/json", StringComparison.OrdinalIgnoreCase) != true)
                {
                    context.Response.StatusCode = (int)HttpStatusCode.UnsupportedMediaType;
                    return;
                }

                using var reader = new StreamReader(context.Request.InputStream, context.Request.ContentEncoding ?? Encoding.UTF8);
                var builder = new StringBuilder();
                var buffer = new char[4096];
                int count;
                while ((count = await reader.ReadAsync(buffer, 0, buffer.Length).ConfigureAwait(false)) > 0)
                {
                    if (builder.Length + count > 16384)
                    {
                        context.Response.StatusCode = (int)HttpStatusCode.RequestEntityTooLarge;
                        return;
                    }
                    builder.Append(buffer, 0, count);
                }
                requestBody = builder.ToString();
            }

            if (context.Request.HttpMethod == "GET")
            {
              var asset = path switch
              {
                                "/favicon.png" => ("favicon.png", "image/png"),
                "/tokens.css" => ("tokens.css", "text/css; charset=utf-8"),
                "/assets/styles.css" => ("styles.css", "text/css; charset=utf-8"),
                "/assets/settings.js" => ("settings.js", "application/javascript; charset=utf-8"),
                "/assets/theme.js" => ("theme.js", "application/javascript; charset=utf-8"),
                "/assets/CAnim-optimized.gif" => ("CAnim-optimized.gif", "image/gif"),
                "/assets/PlusJakartaSans.ttf" => ("PlusJakartaSans.ttf", "font/ttf"),
                _ => (string.Empty, string.Empty),
              };

              if (!string.IsNullOrEmpty(asset.Item1))
              {
                await WriteResponseAsync(context.Response, asset.Item2, ReadAsset(asset.Item1)).ConfigureAwait(false);
                return;
              }
            }

            if (context.Request.HttpMethod == "GET" && path == "/api/settings")
            {
                var json = JsonSerializer.Serialize(this._settingsService.GetSnapshot(), JsonOptions);
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", json).ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "GET" && path == "/api/diagnostics")
            {
                var json = JsonSerializer.Serialize(this._diagnosticsFactory(), JsonOptions);
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", json).ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "GET" && path == "/api/input-events")
            {
                var json = JsonSerializer.Serialize(this._inputEventStore.CreateSnapshot(this._isInputHelperRunning()), JsonOptions);
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", json).ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "GET" && path == "/api/device-binding")
            {
              this._inputEventStore.EnableCapture();
                var json = JsonSerializer.Serialize(
                    this._inputEventStore.CreateBindingSnapshot(
                        this._isInputHelperRunning(),
                        this._selectedPointerDeviceService.GetSnapshot()),
                    JsonOptions);
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", json).ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "POST" && path == "/api/settings")
            {
                var incoming = JsonSerializer.Deserialize<ClickySettings>(requestBody, JsonOptions) ?? ClickySettings.Defaults;
                var saved = this._settingsService.Update(incoming);
                var json = JsonSerializer.Serialize(saved, JsonOptions);
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", json).ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "POST" && path == "/api/preview")
            {
                var request = JsonSerializer.Deserialize<PreviewRequest>(requestBody, JsonOptions);
                this._previewAction(HapticWaveformCatalog.Normalize(request?.Waveform));
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", "{\"ok\":true}").ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "POST" && path == "/api/device-binding")
            {
                var request = JsonSerializer.Deserialize<DeviceBindingRequest>(requestBody, JsonOptions) ?? new DeviceBindingRequest();

                if (request.Clear || request.SelectedDevice == null)
                {
                    this._selectedPointerDeviceService.Clear();
                }
                else
                {
                    this._selectedPointerDeviceService.Update(request.SelectedDevice);
                }

                var json = JsonSerializer.Serialize(
                    this._inputEventStore.CreateBindingSnapshot(
                        this._isInputHelperRunning(),
                        this._selectedPointerDeviceService.GetSnapshot()),
                    JsonOptions);
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", json).ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "POST" && path == "/api/reset-all")
            {
                var resetSettings = this._settingsService.Reset();
                this._selectedPointerDeviceService.Clear();
                this._inputEventStore.Clear();

                var json = JsonSerializer.Serialize(
                    new
                    {
                        ok = true,
                        settings = resetSettings,
                        binding = this._inputEventStore.CreateBindingSnapshot(
                            this._isInputHelperRunning(),
                            this._selectedPointerDeviceService.GetSnapshot()),
                    },
                    JsonOptions);
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", json).ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "GET" && path == "/health")
            {
                await WriteResponseAsync(context.Response, "text/plain; charset=utf-8", "ok").ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "GET" && path == "/favicon.ico")
            {
                context.Response.StatusCode = (int)HttpStatusCode.NoContent;
                return;
            }

            context.Response.StatusCode = (int)HttpStatusCode.NotFound;
            await WriteResponseAsync(context.Response, "text/plain; charset=utf-8", "Not found").ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            Logger.Warning(ex, "Settings server request failed.");

            try
            {
                context.Response.StatusCode = (int)HttpStatusCode.InternalServerError;
                await WriteResponseAsync(context.Response, "text/plain; charset=utf-8", "Internal server error").ConfigureAwait(false);
            }
            catch
            {
            }
        }
        finally
        {
            context.Response.OutputStream.Close();
        }
    }

    private static async Task WriteResponseAsync(HttpListenerResponse response, string contentType, string body)
    {
        var bytes = Encoding.UTF8.GetBytes(body);
      await WriteResponseAsync(response, contentType, bytes).ConfigureAwait(false);
    }

    private static async Task WriteResponseAsync(HttpListenerResponse response, string contentType, byte[] bytes)
    {
        response.ContentType = contentType;
        response.ContentLength64 = bytes.Length;
      response.Headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
        response.Headers["X-Frame-Options"] = "DENY";
        response.Headers["X-Content-Type-Options"] = "nosniff";
        response.Headers["Cache-Control"] = "no-store";
        await response.OutputStream.WriteAsync(bytes, 0, bytes.Length).ConfigureAwait(false);
    }

      private static byte[] ReadAsset(string name)
      {
        using var stream = typeof(ClickySettingsServer).Assembly.GetManifestResourceStream($"Loupedeck.ClickyPlugin.Assets.{name}")
          ?? throw new InvalidOperationException($"Missing settings asset: {name}");
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return buffer.ToArray();
      }

    private bool IsSameOrigin(string? origin)
    {
      return Uri.TryCreate(this.RootUrl, UriKind.Absolute, out var localUri)
        && string.Equals(
          origin,
          localUri.GetLeftPart(UriPartial.Authority),
          StringComparison.OrdinalIgnoreCase);
    }

    private static int FindPort()
    {
        if (IsPortAvailable(PreferredPort))
        {
            return PreferredPort;
        }

        return FindAvailablePort();
    }

    private static bool IsPortAvailable(int port)
    {
        try
        {
            using var tcpListener = new TcpListener(IPAddress.Loopback, port);
            tcpListener.Start();
            return true;
        }
        catch (SocketException)
        {
            return false;
        }
    }

    private static int FindAvailablePort()
    {
        using var tcpListener = new TcpListener(IPAddress.Loopback, 0);
        tcpListener.Start();
        return ((IPEndPoint)tcpListener.LocalEndpoint).Port;
    }

    private sealed class PreviewRequest
    {
        public string? Waveform { get; set; }
    }

    private sealed class DeviceBindingRequest
    {
        public bool Clear { get; set; }

        public ClickySelectedPointerDevice? SelectedDevice { get; set; }
    }
}

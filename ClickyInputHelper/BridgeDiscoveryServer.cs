namespace ClickyInputHelper;

using System;
using System.IO;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

internal sealed class BridgeDiscoveryServer : IDisposable
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    private readonly HttpListener _listener = new();
    private readonly CancellationTokenSource _cancellationTokenSource = new();
    private readonly string _bridgeFilePath;
    private readonly string _defaultBridgeBaseUrl;
    private Task? _serverTask;
    private bool _disposed;

    private BridgeDiscoveryServer(string defaultBridgeBaseUrl, string bridgeFilePath)
    {
        this._defaultBridgeBaseUrl = NormalizeBridgeBaseUrl(defaultBridgeBaseUrl);
        this._bridgeFilePath = bridgeFilePath;
        this._listener.Prefixes.Add($"http://127.0.0.1:{HelperOptions.DefaultDiscoveryPort}/");
        this._listener.Start();
        this._serverTask = Task.Run(() => this.RunAsync(this._cancellationTokenSource.Token));
    }

    public static BridgeDiscoveryServer? TryStart(HelperOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);

        try
        {
            return new BridgeDiscoveryServer(options.BridgeBaseUrl, options.BridgeFilePath);
        }
        catch
        {
            return null;
        }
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
        catch
        {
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
        catch
        {
        }
    }

    private async Task HandleRequestAsync(HttpListenerContext context)
    {
        try
        {
            var path = context.Request.Url?.AbsolutePath ?? "/";
            var hasOrigin = !string.IsNullOrWhiteSpace(context.Request.Headers["Origin"]);
            var isSameOrigin = IsSameOrigin(context.Request.Headers["Origin"]);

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

            if (context.Request.HttpMethod == "GET" && path == "/discover")
            {
                var payload = JsonSerializer.Serialize(new DiscoverySnapshot
                {
                    BridgeBaseUrl = this.ResolveBridgeBaseUrl(),
                    DiscoveryPort = HelperOptions.DefaultDiscoveryPort,
                    HelperRunning = true,
                    DiscoveredAtUtc = DateTimeOffset.UtcNow,
                }, JsonOptions);
                await WriteResponseAsync(context.Response, "application/json; charset=utf-8", payload).ConfigureAwait(false);
                return;
            }

            if (context.Request.HttpMethod == "GET" && path == "/health")
            {
                await WriteResponseAsync(context.Response, "text/plain; charset=utf-8", "ok").ConfigureAwait(false);
                return;
            }

            context.Response.StatusCode = (int)HttpStatusCode.NotFound;
            await WriteResponseAsync(context.Response, "text/plain; charset=utf-8", "Not found").ConfigureAwait(false);
        }
        catch
        {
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

    private string ResolveBridgeBaseUrl()
    {
        try
        {
            if (File.Exists(this._bridgeFilePath))
            {
                var fileValue = File.ReadAllText(this._bridgeFilePath).Trim();
                if (!string.IsNullOrWhiteSpace(fileValue))
                {
                    return NormalizeBridgeBaseUrl(fileValue);
                }
            }
        }
        catch
        {
        }

        return this._defaultBridgeBaseUrl;
    }

    private static bool IsSameOrigin(string? origin)
    {
        return string.Equals(
            origin,
            $"http://127.0.0.1:{HelperOptions.DefaultDiscoveryPort}",
            StringComparison.OrdinalIgnoreCase);
    }

    private static async Task WriteResponseAsync(HttpListenerResponse response, string contentType, string body)
    {
        var bytes = Encoding.UTF8.GetBytes(body);
        response.ContentType = contentType;
        response.ContentEncoding = Encoding.UTF8;
        response.ContentLength64 = bytes.Length;
        response.Headers["Cache-Control"] = "no-store";
        await response.OutputStream.WriteAsync(bytes, 0, bytes.Length).ConfigureAwait(false);
    }

    private static string NormalizeBridgeBaseUrl(string bridgeBaseUrl) =>
        (string.IsNullOrWhiteSpace(bridgeBaseUrl) ? "http://127.0.0.1:65439" : bridgeBaseUrl.Trim()).TrimEnd('/');

    private sealed class DiscoverySnapshot
    {
        public string BridgeBaseUrl { get; init; } = string.Empty;

        public int DiscoveryPort { get; init; }

        public bool HelperRunning { get; init; }

        public DateTimeOffset DiscoveredAtUtc { get; init; }
    }
}

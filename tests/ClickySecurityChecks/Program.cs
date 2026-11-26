namespace Loupedeck.ClickyPlugin;

using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;

internal static class Program
{
    private static async Task Main(string[] args)
    {
        var plugin = new Plugin();
        using var store = new ClickyInputEventStore();
        using var server = new ClickySettingsServer(
            new ClickySettingsService(plugin),
            _ => { },
            () => new ClickyDiagnosticsSnapshot(),
            store,
            new ClickySelectedPointerDeviceService(plugin),
            () => true);
        server.Start();

        if (args.Contains("--serve"))
        {
            Console.WriteLine(server.RootUrl);
            await Task.Delay(Timeout.InfiniteTimeSpan);
            return;
        }

        using var client = new HttpClient { BaseAddress = new Uri(server.RootUrl) };
        using var page = await client.GetAsync("/");
        Require(page.StatusCode == HttpStatusCode.OK, "local settings page loads");
        var html = await page.Content.ReadAsStringAsync();
        var match = Regex.Match(html, "name=\"clicky-session-token\" content=\"([A-F0-9]{64})\"");
        Require(match.Success, "page contains a random session token");
        Require(html.Contains("href=\"/favicon.png\""), "page declares a local PNG favicon");
        using var favicon = await client.GetAsync("/favicon.png");
        var faviconBytes = await favicon.Content.ReadAsByteArrayAsync();
        Require(favicon.StatusCode == HttpStatusCode.OK
            && favicon.Content.Headers.ContentType?.MediaType == "image/png"
            && faviconBytes.Length > 8
            && faviconBytes[..8].SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }), "local favicon is served as a PNG image");
        var token = match.Groups[1].Value;
        Require(page.Headers.GetValues("Content-Security-Policy").Single().Contains("connect-src 'self'"), "outbound connections are restricted");
        Require(!html.Contains("analytics.dzintarsit.lv") && !html.Contains("fonts.googleapis.com"), "page has no remote scripts or fonts");

        using var missingToken = await client.GetAsync("/api/settings");
        Require(missingToken.StatusCode == HttpStatusCode.Forbidden, "API rejects missing token");
        using var wrongToken = new HttpRequestMessage(HttpMethod.Get, "/api/settings");
        wrongToken.Headers.Add("X-Clicky-Token", "wrong");
        using var wrongResponse = await client.SendAsync(wrongToken);
        Require(wrongResponse.StatusCode == HttpStatusCode.Forbidden, "API rejects wrong token");

        using var foreignRequest = new HttpRequestMessage(HttpMethod.Get, "/api/input-events");
        foreignRequest.Headers.Add("Origin", "https://clicky.dzintarsit.lv");
        foreignRequest.Headers.Add("X-Clicky-Token", token);
        using var foreignResponse = await client.SendAsync(foreignRequest);
        Require(foreignResponse.StatusCode == HttpStatusCode.Forbidden, "website origin cannot read click events");
        using var foreignCommand = new HttpRequestMessage(HttpMethod.Post, "/api/preview");
        foreignCommand.Headers.Add("Origin", "https://clicky.dzintarsit.lv");
        foreignCommand.Headers.Add("X-Clicky-Token", token);
        foreignCommand.Content = JsonContent.Create(new { waveform = "completed" });
        using var foreignCommandResponse = await client.SendAsync(foreignCommand);
        Require(foreignCommandResponse.StatusCode == HttpStatusCode.Forbidden, "website origin cannot send commands");
        using var preflight = new HttpRequestMessage(HttpMethod.Options, "/api/settings");
        preflight.Headers.Add("Origin", "https://clicky.dzintarsit.lv");
        preflight.Headers.Add("Access-Control-Request-Method", "POST");
        using var preflightResponse = await client.SendAsync(preflight);
        Require(preflightResponse.StatusCode == HttpStatusCode.Forbidden, "website origin cannot preflight commands");
        using var badHost = new HttpRequestMessage(HttpMethod.Get, "/");
        badHost.Headers.Host = $"attacker.example:{client.BaseAddress.Port}";
        using var badHostResponse = await client.SendAsync(badHost);
        Require(!badHostResponse.IsSuccessStatusCode, "foreign host header is rejected");

        client.DefaultRequestHeaders.Add("X-Clicky-Token", token);
        using var settings = await client.GetAsync("/api/settings");
        Require(settings.IsSuccessStatusCode, "local session can read settings");
        using var save = await client.PostAsJsonAsync("/api/settings", new { enabled = false });
        Require(save.IsSuccessStatusCode && (await save.Content.ReadAsStringAsync()).Contains("\"enabled\":false"), "local session can save settings");
        using var wrongType = await client.PostAsync("/api/settings", new StringContent("{}"));
        Require(wrongType.StatusCode == HttpStatusCode.UnsupportedMediaType, "API rejects non-JSON request bodies");
        using var oversized = await client.PostAsJsonAsync("/api/settings", new { data = new string('x', 17000) });
        Require(oversized.StatusCode == HttpStatusCode.RequestEntityTooLarge, "API rejects oversized request bodies");
        using var injected = await client.PostAsJsonAsync("/api/input-events", new { button = "left" });
        Require(injected.StatusCode == HttpStatusCode.NotFound, "external input injection endpoint is absent");
        Require((await client.GetByteArrayAsync("/assets/PlusJakartaSans.ttf")).Length > 10000, "bundled font is served locally");
        Require((await client.GetByteArrayAsync("/assets/CAnim-optimized.gif")).Length > 10000, "bundled logo is served locally");

        var click = new ClickyInputEventRecord { Button = "left", DeviceLabel = "Test mouse", OccurredAtUtc = DateTimeOffset.UtcNow };
        store.Record(click);
        Require(store.CreateSnapshot(true).Events.Length == 0, "clicks are not retained outside device capture");
        using var binding = await client.GetAsync("/api/device-binding");
        Require(binding.IsSuccessStatusCode, "device picker starts capture");
        store.Record(click);
        Require(store.CreateSnapshot(true).Events.Length == 1, "device capture retains temporary samples");
        await Task.Delay(TimeSpan.FromSeconds(5));
        Require(store.CreateSnapshot(true).Events.Length == 0, "temporary click samples expire");
        Console.WriteLine("All Clicky security checks passed.");
    }

    private static void Require(bool condition, string description)
    {
        if (!condition)
        {
            throw new InvalidOperationException($"Failed: {description}");
        }
        Console.WriteLine($"PASS: {description}");
    }
}

internal sealed class Plugin
{
    private readonly Dictionary<string, string> _settings = new();
    public bool TryGetPluginSetting(string key, out string value) => this._settings.TryGetValue(key, out value!);
    public void SetPluginSetting(string key, string value) => this._settings[key] = value;
}

internal static class Logger
{
    public static void Info(string text) { }
    public static void Warning(Exception exception, string text) { }
    public static void Error(Exception exception, string text) { }
}
# Clicky

![Clicky logo](ClickyPlugin/src/package/metadata/Icon256x256.png)

Clicky is a free and open-source Logitech Options+ plugin that adds haptic feedback to supported mouse clicks.

Homepage: https://clicky.dzintarsit.lv/

## Requirements

- Windows
- .NET 8 SDK
- Logitech Options+
- `PluginApi.dll` available through a local Logi Plugin Service install

## Current Device Focus

- MX Master 4

## Build

From the solution:

```powershell
dotnet build .\ClickyPlugin\ClickyPlugin.sln
```

Or from the plugin project directly:

```powershell
dotnet build .\ClickyPlugin\src\ClickyPlugin.csproj
```

The current release package keeps mouse input handling inside the plugin, so the packaged `.lplug4` does not rely on a separate helper executable.

To build without installing or reloading the plugin and run the security checks:

```powershell
dotnet build .\ClickyPlugin\ClickyPlugin.sln -c Release -p:ClickySkipInstall=true
dotnet run --project .\tests\ClickySecurityChecks\ClickySecurityChecks.csproj
logiplugintool pack .\ClickyPlugin\bin\Release .\ClickyPlugin\Clicky-1.0.5.lplug4
logiplugintool verify .\ClickyPlugin\Clicky-1.0.5.lplug4
```

## Settings and Privacy

Use the **Open Clicky Settings** action in Logitech Options+ to open the page served by the plugin on its loopback address. The page and its font are bundled with the plugin and work without the website. Settings APIs require a per-run token and reject requests from other browser origins.

Clicky processes mouse clicks locally for haptic feedback. During device selection, up to 32 recent samples are kept in memory and cleared shortly after the picker stops polling. The local API is designed to protect against websites, not malicious programs already running under the same Windows account. Older plugin versions used the hosted settings page and should be updated.

## Repository Layout

```text
ClickyPlugin/
  ClickyPlugin.sln
  manifest.json
  src/
ClickyInputHelper/
LICENSE
NOTICE
README.md
```

`ClickyInputHelper/` is kept in the repository for related input experiments and utilities, but the current public package is built from `ClickyPlugin/`.

## Troubleshooting

### The settings page does not connect

- Open Clicky from Logitech Options+ first.
- Run the **Open Clicky Settings** action again. The local port may change if the preferred port is in use.
- Check that Logitech Options+ and the plugin are running on the same PC.

### Haptics do not fire

- Make sure haptics are enabled.
- Test a waveform with the Preview button first.
- Confirm the MX Master 4 is the active supported device.
- If the device filter is active, verify the correct mouse is selected.

### The wrong mouse was selected

- Open the settings page again.
- Choose the correct device.
- Clear saved Clicky data and bind again if needed.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## Support

- If you want to support the project, starring the repository helps.
- If you want to support it directly, PayPal is available here:
  https://paypal.me/dzintars999

## License

Apache License 2.0. See `LICENSE` and `NOTICE`.

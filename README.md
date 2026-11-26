# Clicky

![Clicky logo](ClickyPlugin/src/package/metadata/Icon256x256.png)

Clicky is a free, open-source Logitech Options+ plugin for adding haptic feedback to supported mouse clicks on Windows.

Project site: https://clicky.dzintarsit.lv/

## Features

- Configure haptic waveforms independently for left, right, and middle clicks.
- Preview waveforms and choose from presets.
- Import and export settings as JSON.
- Select a pointer device when more than one mouse is connected.
- Open settings locally through Logitech Options+.

## Compatibility

- Windows
- Logitech Options+
- A supported Logitech mouse with haptic feedback; current device focus is MX Master 4.

Device support depends on the mouse and its firmware. Behavior may vary across models.

## Install

There is not yet a downloadable package on [GitHub Releases](https://github.com/avixityyt/Clicky/releases). Build and verify a local `.lplug4` package using the steps below, then install it through Logitech's plugin installation flow. Open **Clicky Settings** in Logitech Options+ to configure the plugin.

## Privacy and Security

The settings page and its font are bundled with the plugin and served from the local computer. The plugin does not need the project website to open settings. Local settings API requests require a per-run token and reject requests from other browser origins.

Click events are processed locally for haptic feedback. Device selection temporarily captures up to 32 recent samples in memory; samples expire shortly after the picker stops polling. This protects the local API from browser-based cross-origin requests, not from other software already running under the same Windows account.

## Build and Test

Requirements: .NET 8 SDK, Logitech Options+ / Plugin Service, and the Logitech `PluginApi.dll` available to the build.

Build without installing or reloading a local plugin:

```powershell
dotnet build .\ClickyPlugin\ClickyPlugin.sln -c Release -p:ClickySkipInstall=true
dotnet run --project .\tests\ClickySecurityChecks\ClickySecurityChecks.csproj
```

To package and verify a release build, install `logiplugintool` and run:

```powershell
logiplugintool pack .\ClickyPlugin\bin\Release .\ClickyPlugin\Clicky-1.0.5.lplug4
logiplugintool verify .\ClickyPlugin\Clicky-1.0.5.lplug4
```

## Repository Layout

```text
ClickyPlugin/       Logitech Options+ plugin and package metadata
ClickyInputHelper/  Supporting helper utilities; not included in the current plugin package
tests/              Local settings API security checks
```

## Troubleshooting

### Settings do not open

- Make sure Clicky is running in Logitech Options+.
- Open **Clicky Settings** again; the local port can change if the preferred port is already in use.
- Confirm Logitech Options+ and the plugin are running on the same PC.

### Haptics do not work

- Confirm the connected mouse supports haptic feedback.
- Enable haptics for the button and try the waveform preview.
- If device selection is enabled, check that the intended mouse is selected.

## Support

- Report bugs or request features through [GitHub Issues](https://github.com/avixityyt/Clicky/issues).
- Project site: https://clicky.dzintarsit.lv/
- Support development: [PayPal](https://paypal.me/dzintars999).

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

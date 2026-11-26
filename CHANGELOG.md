# Changelog

## 1.0.5

- Serve the full settings page and its font locally, without a hosted settings bridge.
- Require a session token and reject cross-origin requests to local settings APIs.
- Limit device-picker click samples to temporary in-memory capture and remove per-click logging.
- Remove the legacy helper input-injection endpoint and add local API security checks.
- Use the bundled Clicky app icon as the local settings tab favicon.

## 1.0.4

- Stopped shipping PluginApi runtime files inside the plugin package.
- Updated packaging so the host-provided PluginApi is used at runtime.

## 1.0.3

- Moved click input handling into the plugin package.
- Added device-aware raw input with global hook fallback.
- Updated settings and diagnostics for the current device selection flow.

## 1.0.2

- Improved setup and device selection behavior.

## 1.0.1

- Settings and setup updates.

## 1.0.0

- Initial release.

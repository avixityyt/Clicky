(() => {
  const sessionToken = document.querySelector('meta[name="clicky-session-token"]').content;
  const waveforms = [
    { id: "sharp_state_change", label: "Sharp State Change" },
    { id: "damp_state_change", label: "Damp State Change" },
    { id: "sharp_collision", label: "Sharp Collision" },
    { id: "damp_collision", label: "Damp Collision" },
    { id: "subtle_collision", label: "Subtle Collision" },
    { id: "happy_alert", label: "Happy Alert" },
    { id: "angry_alert", label: "Angry Alert" },
    { id: "completed", label: "Completed" },
    { id: "square", label: "Square" },
    { id: "wave", label: "Wave" },
    { id: "firework", label: "Firework" },
    { id: "mad", label: "Mad" },
    { id: "knock", label: "Knock" },
    { id: "jingle", label: "Jingle" },
    { id: "ringing", label: "Ringing" }
  ];

  const defaults = {
    enabled: true,
    leftEnabled: true,
    rightEnabled: true,
    middleEnabled: true,
    leftWaveform: "sharp_state_change",
    rightWaveform: "sharp_state_change",
    middleWaveform: "sharp_state_change"
  };

  const presets = {
    subtle: {
      enabled: true,
      leftEnabled: true,
      rightEnabled: true,
      middleEnabled: true,
      leftWaveform: "subtle_collision",
      rightWaveform: "subtle_collision",
      middleWaveform: "subtle_collision"
    },
    balanced: {
      enabled: true,
      leftEnabled: true,
      rightEnabled: true,
      middleEnabled: true,
      leftWaveform: "sharp_state_change",
      rightWaveform: "damp_state_change",
      middleWaveform: "subtle_collision"
    },
    punchy: {
      enabled: true,
      leftEnabled: true,
      rightEnabled: true,
      middleEnabled: true,
      leftWaveform: "sharp_collision",
      rightWaveform: "sharp_collision",
      middleWaveform: "completed"
    },
    quiet_office: {
      enabled: true,
      leftEnabled: true,
      rightEnabled: true,
      middleEnabled: false,
      leftWaveform: "subtle_collision",
      rightWaveform: "damp_collision",
      middleWaveform: "subtle_collision"
    }
  };

  const toggleIds = ["enabled", "leftEnabled", "rightEnabled", "middleEnabled"];
  const selectIds = ["leftWaveform", "rightWaveform", "middleWaveform", "previewWaveform"];
  const controls = Object.fromEntries([...toggleIds, ...selectIds].map((id) => [id, document.getElementById(id)]));
  const saveButton = document.getElementById("saveButton");
  const resetButton = document.getElementById("resetButton");
  const previewButton = document.getElementById("previewButton");
  const previewButtons = Array.from(document.querySelectorAll("[data-preview-target]"));
  const presetButtons = Array.from(document.querySelectorAll("[data-preset-id]"));
  const status = document.getElementById("status");
  const connectionLabel = document.getElementById("connectionLabel");
  const connectionPill = document.getElementById("connectionPill");
  const toggleLabels = Object.fromEntries(
    Array.from(document.querySelectorAll("[data-toggle-label]")).map((node) => [node.dataset.toggleLabel, node])
  );
  const exportButton = document.getElementById("exportButton");
  const importButton = document.getElementById("importButton");
  const importFileInput = document.getElementById("importFileInput");
  const changeDeviceButton = document.getElementById("changeDeviceButton");
  const openDevicePickerButton = document.getElementById("openDevicePickerButton");
  const clearSavedDataButton = document.getElementById("clearSavedDataButton");
  const selectedDeviceSummary = document.getElementById("selectedDeviceSummary");
  const selectedDeviceMeta = document.getElementById("selectedDeviceMeta");
  const selectedDeviceWarning = document.getElementById("selectedDeviceWarning");
  const bindingStrategySelect = document.getElementById("bindingStrategySelect");
  const bindingStrategyMeta = document.getElementById("bindingStrategyMeta");
  const captureDeviceButton = document.getElementById("captureDeviceButton");
  const captureDeviceButtonModal = document.getElementById("captureDeviceButtonModal");
  const testSelectedDeviceButton = document.getElementById("testSelectedDeviceButton");
  const devicePickerModal = document.getElementById("devicePickerModal");
  const devicePickerStatus = document.getElementById("devicePickerStatus");
  const devicePickerList = document.getElementById("devicePickerList");
  const refreshDevicePickerButton = document.getElementById("refreshDevicePickerButton");
  const clearDeviceBindingButton = document.getElementById("clearDeviceBindingButton");
  const closeDevicePickerButton = document.getElementById("closeDevicePickerButton");
  const refreshDiagnosticsButton = document.getElementById("refreshDiagnosticsButton");
  const diagnosticsSection = document.getElementById("diagnosticsSection");
  const diagnostics = {
    bridge: document.getElementById("diagnosticBridge"),
    hook: document.getElementById("diagnosticHook"),
    inputMode: document.getElementById("diagnosticInputMode"),
    runtime: document.getElementById("diagnosticRuntime"),
    waveforms: document.getElementById("diagnosticWaveforms"),
    loadedAt: document.getElementById("diagnosticLoadedAt")
  };
  const inputTraceList = document.getElementById("inputTraceList");
  const inputTraceSummary = document.getElementById("inputTraceSummary");
  const candidateEvolutionList = document.getElementById("candidateEvolutionList");
  const candidateEvolutionSummary = document.getElementById("candidateEvolutionSummary");
  const loadingOverlay = document.getElementById("loadingOverlay");
  const loadingLabel = document.getElementById("loadingLabel");
  const pageBody = document.body;

  let developerMode = resolveDeveloperMode();
  let developerPollTimer = null;
  let deviceBindingPollTimer = null;
  let deviceBindingSnapshot = null;
  let forceDevicePickerOpen = false;
  let devicePickerDismissed = false;
  let captureSession = null;
  let capturePollTimer = null;
  let captureTimeout = null;
  let testSession = null;
  let testPollTimer = null;
  let testTimeout = null;

  populateWaveformOptions();
  applyDeveloperMode();

  function resolveDeveloperMode() {
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash.replace(/^#/, "");
    const hashParams = new URLSearchParams(hash);
    const devToken = hash === "dev" || hashParams.get("dev") === "1";
    const queryToken = params.get("dev") === "1";
    return queryToken || devToken;
  }

  function apiFetch(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set("X-Clicky-Token", sessionToken);
    return fetch(path, { ...options, headers });
  }

  function cloneSettings(settings) {
    return {
      enabled: !!settings.enabled,
      leftEnabled: !!settings.leftEnabled,
      rightEnabled: !!settings.rightEnabled,
      middleEnabled: !!settings.middleEnabled,
      leftWaveform: settings.leftWaveform || defaults.leftWaveform,
      rightWaveform: settings.rightWaveform || defaults.rightWaveform,
      middleWaveform: settings.middleWaveform || defaults.middleWaveform
    };
  }

  function getDeviceKey(device) {
    return (device && (device.sourceKey || device.devicePath || `${device.deviceLabel || ""}|${device.vendorId || ""}|${device.productId || ""}|${device.connectionType || ""}`)) || "";
  }

  function formatConnectionType(connectionType) {
    switch ((connectionType || "").toLowerCase()) {
      case "bluetooth":
        return "Bluetooth";
      case "receiver":
        return "Receiver";
      case "receiver-shared":
        return "Shared Logitech receiver";
      case "synthetic":
        return "Built-in or synthetic";
      case "internal":
        return "Internal pointer";
      case "external":
        return "External pointer";
      case "plugin":
        return "Plugin";
      default:
        return connectionType || "Unknown";
    }
  }

  function formatBindingStrategy(strategy) {
    switch ((strategy || "").toLowerCase()) {
      case "exact_path":
        return "Exact device path";
      case "vid_pid_connection":
        return "VID/PID + connection";
      case "source_fingerprint":
        return "Observed source fingerprint";
      default:
        return "Auto";
    }
  }

  function describeBindingStrategy(strategy) {
    switch ((strategy || "").toLowerCase()) {
      case "exact_path":
        return "Only matches the exact raw input path. Use this when the device identity stays stable on this PC.";
      case "vid_pid_connection":
        return "Matches by vendor, product, and connection type. This is broader and can overlap on shared receivers.";
      case "source_fingerprint":
        return "Matches the observed source fingerprint. Use this when you want Clicky to follow exactly what the picker saw.";
      default:
        return "Prefers the most specific identity available, then falls back when needed. Stored on this PC only.";
    }
  }

  function formatDeviceMeta(device) {
    return [
      formatConnectionType(device.connectionType),
      device.vendorId && device.productId ? `${device.vendorId}:${device.productId}` : ""
    ]
      .filter(Boolean)
      .join(" - ");
  }

  function formatDeviceWarning(device) {
    if (!device) {
      return "";
    }

    if (device.warning) {
      return device.warning;
    }

    if (device.isSharedReceiver) {
      return "This source looks shared, so more than one paired Logitech device may appear under it.";
    }

    if (device.isLikelyAmbiguous) {
      return "This source is not uniquely identifiable on this PC.";
    }

    return "";
  }

  function formatCandidateStats(candidate) {
    const parts = [];
    if (candidate.seenCount) {
      parts.push(`Seen ${candidate.seenCount} time${candidate.seenCount === 1 ? "" : "s"}`);
    }

    if (candidate.firstSeenUtc) {
      parts.push(`First ${new Date(candidate.firstSeenUtc).toLocaleTimeString()}`);
    }

    if (candidate.lastSeenUtc) {
      parts.push(`Last ${new Date(candidate.lastSeenUtc).toLocaleTimeString()}`);
    }

    if (candidate.lastButton) {
      parts.push(`Last button: ${candidate.lastButton}`);
    }

    return parts.join(" - ");
  }

  function getCurrentBindingStrategy() {
    return bindingStrategySelect && bindingStrategySelect.value
      ? bindingStrategySelect.value
      : "auto";
  }

  function setBindingStrategy(strategy) {
    if (bindingStrategySelect) {
      bindingStrategySelect.value = strategy || "auto";
    }

    if (bindingStrategyMeta) {
      bindingStrategyMeta.textContent = `${describeBindingStrategy(strategy)} Stored on this PC only.`;
    }
  }

  function populateWaveformOptions() {
    for (const selectId of selectIds) {
      const select = controls[selectId];
      if (!select) {
        continue;
      }

      select.innerHTML = "";

      for (const waveform of waveforms) {
        const option = document.createElement("option");
        option.value = waveform.id;
        option.textContent = waveform.label;
        select.appendChild(option);
      }
    }

    if (controls.previewWaveform) {
      controls.previewWaveform.value = defaults.leftWaveform;
    }
  }

  function applyDeveloperMode() {
    if (!diagnosticsSection) {
      return;
    }

    diagnosticsSection.hidden = !developerMode;
    diagnosticsSection.style.display = developerMode ? "" : "none";
  }

  function setBusy(isBusy, message, options = {}) {
    const showOverlay = options.showOverlay ?? isBusy;

    if (saveButton) {
      saveButton.disabled = isBusy;
    }

    if (resetButton) {
      resetButton.disabled = isBusy;
    }

    if (previewButton) {
      previewButton.disabled = isBusy;
    }

    for (const button of previewButtons) {
      button.disabled = isBusy;
    }

    for (const button of presetButtons) {
      button.disabled = isBusy;
    }

    if (exportButton) {
      exportButton.disabled = isBusy;
    }

    if (importButton) {
      importButton.disabled = isBusy;
    }

    if (refreshDiagnosticsButton) {
      refreshDiagnosticsButton.disabled = isBusy;
    }

    if (changeDeviceButton) {
      changeDeviceButton.disabled = isBusy;
    }

    if (captureDeviceButton) {
      captureDeviceButton.disabled = isBusy;
    }

    if (captureDeviceButtonModal) {
      captureDeviceButtonModal.disabled = isBusy;
    }

    if (testSelectedDeviceButton) {
      testSelectedDeviceButton.disabled = isBusy;
    }

    if (loadingOverlay && loadingLabel) {
      loadingOverlay.classList.toggle("is-visible", showOverlay);
      loadingOverlay.setAttribute("aria-hidden", String(!showOverlay));
      loadingLabel.textContent = message || "Working...";
    }
  }

  function setInitialLoading(isLoading) {
    pageBody.classList.toggle("is-loading", isLoading);
    pageBody.setAttribute("aria-busy", String(isLoading));
  }

  function setStatus(message, tone) {
    if (!status) {
      return;
    }

    status.textContent = message;
    status.className = tone ? `status ${tone}` : "status";
  }

  function setDiagnosticValue(node, text, tone) {
    if (!node) {
      return;
    }

    node.textContent = text;
    node.dataset.state = tone || "muted";
  }

  function escapeHtml(value) {
    return String(value || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll("\"", "&quot;")
      .replaceAll("'", "&#39;");
  }

  function setConnectionState(isConnected, detail) {
    if (connectionLabel) {
      connectionLabel.textContent = isConnected ? "Connected locally" : detail;
    }

    if (connectionPill) {
      connectionPill.dataset.state = isConnected ? "connected" : "disconnected";
    }
  }

  function setDevicePickerVisible(isVisible) {
    if (!devicePickerModal) {
      return;
    }

    devicePickerModal.hidden = !isVisible;
    devicePickerModal.setAttribute("aria-hidden", String(!isVisible));
  }

  function syncToggleLabels() {
    if (toggleLabels.enabled && controls.enabled) {
      toggleLabels.enabled.textContent = controls.enabled.checked ? "Enabled" : "Disabled";
    }

    for (const id of ["leftEnabled", "rightEnabled", "middleEnabled"]) {
      if (toggleLabels[id] && controls[id]) {
        toggleLabels[id].textContent = controls[id].checked ? "On" : "Off";
      }
    }
  }

  function readForm() {
    return cloneSettings({
      enabled: controls.enabled && controls.enabled.checked,
      leftEnabled: controls.leftEnabled && controls.leftEnabled.checked,
      rightEnabled: controls.rightEnabled && controls.rightEnabled.checked,
      middleEnabled: controls.middleEnabled && controls.middleEnabled.checked,
      leftWaveform: controls.leftWaveform && controls.leftWaveform.value,
      rightWaveform: controls.rightWaveform && controls.rightWaveform.value,
      middleWaveform: controls.middleWaveform && controls.middleWaveform.value
    });
  }

  function writeForm(settings) {
    const normalized = cloneSettings({
      enabled: settings.enabled,
      leftEnabled: settings.leftEnabled,
      rightEnabled: settings.rightEnabled,
      middleEnabled: settings.middleEnabled,
      leftWaveform: settings.leftWaveform || settings.leftProfile,
      rightWaveform: settings.rightWaveform || settings.rightProfile,
      middleWaveform: settings.middleWaveform || settings.middleProfile
    });

    if (controls.enabled) {
      controls.enabled.checked = normalized.enabled;
    }

    if (controls.leftEnabled) {
      controls.leftEnabled.checked = normalized.leftEnabled;
    }

    if (controls.rightEnabled) {
      controls.rightEnabled.checked = normalized.rightEnabled;
    }

    if (controls.middleEnabled) {
      controls.middleEnabled.checked = normalized.middleEnabled;
    }

    if (controls.leftWaveform) {
      controls.leftWaveform.value = normalized.leftWaveform;
    }

    if (controls.rightWaveform) {
      controls.rightWaveform.value = normalized.rightWaveform;
    }

    if (controls.middleWaveform) {
      controls.middleWaveform.value = normalized.middleWaveform;
    }

    if (controls.previewWaveform && controls.leftWaveform) {
      controls.previewWaveform.value = controls.leftWaveform.value;
    }

    syncToggleLabels();
  }

  function buildSelectedDevicePayload(candidate) {
    return {
      ...candidate,
      sourceKey: getDeviceKey(candidate),
      bindingStrategy: getCurrentBindingStrategy()
    };
  }

  function findCandidateByKey(candidates, key) {
    return (Array.isArray(candidates) ? candidates : []).find((candidate) => getDeviceKey(candidate) === key) || null;
  }

  async function fetchInputEventsSnapshot() {
    const response = await apiFetch("/api/input-events", {
      cache: "no-store",
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return response.json();
  }

  function renderCandidateEvolution(snapshot) {
    if (!developerMode || !candidateEvolutionList || !candidateEvolutionSummary) {
      return;
    }

    const candidates = Array.isArray(snapshot && snapshot.candidates) ? snapshot.candidates : [];
    if (!candidates.length) {
      candidateEvolutionSummary.textContent = "No device fingerprints observed yet.";
      candidateEvolutionList.innerHTML = '<li class="input-trace-empty">No candidates observed yet.</li>';
      return;
    }

    candidateEvolutionSummary.textContent = `${candidates.length} candidate source${candidates.length === 1 ? "" : "s"} observed.`;
    candidateEvolutionList.innerHTML = candidates.map((candidate) => {
      const warning = formatDeviceWarning(candidate);
      const meta = [
        formatDeviceMeta(candidate),
        `Identity: ${candidate.identityKind || "unknown"}`,
        `Key: ${getDeviceKey(candidate)}`
      ]
        .filter(Boolean)
        .join(" - ");

      return `
        <li class="input-trace-item ${candidate.isSelected ? "is-allowed" : ""}">
          <div class="input-trace-main">
            <strong>${escapeHtml(candidate.deviceLabel || "Unknown device")}</strong>
            <span>${escapeHtml(meta)}</span>
          </div>
          <div class="input-trace-side">
            <span>${escapeHtml(formatCandidateStats(candidate) || "No timing data")}</span>
            ${warning ? `<span class="device-picker-item-warning">${escapeHtml(warning)}</span>` : ""}
          </div>
        </li>
      `;
    }).join("");
  }

  function renderDeviceBinding(snapshot) {
    deviceBindingSnapshot = snapshot;

    const selectedDevice = snapshot && snapshot.selectedDevice ? snapshot.selectedDevice : null;
    const candidates = Array.isArray(snapshot && snapshot.candidates) ? snapshot.candidates : [];
    const selectedStrategy = selectedDevice && selectedDevice.bindingStrategy
      ? selectedDevice.bindingStrategy
      : getCurrentBindingStrategy();

    if (selectedDeviceSummary) {
      selectedDeviceSummary.textContent = selectedDevice
        ? `${selectedDevice.deviceLabel || "Selected device"} is active.`
        : "No specific device selected yet.";
    }

    if (selectedDeviceMeta) {
      selectedDeviceMeta.textContent = selectedDevice
        ? `${formatDeviceMeta(selectedDevice)}. Strategy: ${formatBindingStrategy(selectedStrategy)}. Only clicks from this hardware entry are authorized now.`
        : "Click any input device once, then bind Clicky to the exact hardware entry you want it to follow.";
    }

    setBindingStrategy(selectedStrategy);

    if (selectedDeviceWarning) {
      const warning = formatDeviceWarning(selectedDevice);
      selectedDeviceWarning.hidden = !warning;
      selectedDeviceWarning.textContent = warning;
    }

    if (clearDeviceBindingButton) {
      clearDeviceBindingButton.hidden = !selectedDevice;
    }

    if (testSelectedDeviceButton) {
      testSelectedDeviceButton.disabled = !selectedDevice;
    }

    if (devicePickerStatus) {
      if (!snapshot.helperRunning) {
        devicePickerStatus.textContent = "Mouse input is not active right now.";
      } else if (captureSession) {
        devicePickerStatus.textContent = `Capture running. Click only the target device. Captured ${captureSession.totalClicks} click${captureSession.totalClicks === 1 ? "" : "s"} so far.`;
      } else if (testSession) {
        devicePickerStatus.textContent = "Test running. Click the selected device once now.";
      } else if (candidates.length > 0) {
        devicePickerStatus.textContent = selectedDevice
          ? "Choose a different input entry if you want to rebind Clicky."
          : "Choose the input entry Clicky should follow.";
      } else {
        devicePickerStatus.textContent = "Click any mouse or pointer once. It will appear here after Clicky sees it.";
      }
    }

    if (devicePickerList) {
      if (!candidates.length) {
        devicePickerList.innerHTML = '<li class="device-picker-empty">No input devices have been observed yet.</li>';
      } else {
        devicePickerList.innerHTML = candidates.map((candidate) => {
          const isSelected = !!candidate.isSelected;
          const badgeText = isSelected
            ? "Selected"
            : candidate.isSharedReceiver
              ? "Shared"
              : candidate.isMxMaster4
                ? "Recognized"
                : "Available";
          const warning = formatDeviceWarning(candidate);
          const buttonMarkup = `<button class="button ${isSelected ? "button-primary" : "button-ghost"} button-compact" type="button" data-device-select="${escapeHtml(getDeviceKey(candidate))}" ${isSelected ? "disabled" : ""}>${isSelected ? "Selected" : "Use this device"}</button>`;

          return `
            <li class="device-picker-item ${isSelected ? "is-selected" : ""}">
              <div class="device-picker-item-main">
                <div class="device-picker-item-head">
                  <strong>${escapeHtml(candidate.deviceLabel || "Unknown device")}</strong>
                  <span class="device-picker-item-badge">${badgeText}</span>
                </div>
                <span class="device-picker-item-meta">${escapeHtml(formatDeviceMeta(candidate))}</span>
                <span class="device-picker-item-stats">${escapeHtml(formatCandidateStats(candidate) || "No timing data")}</span>
                <code class="device-picker-item-path">${escapeHtml(candidate.devicePath || "No device path")}</code>
                ${warning ? `<span class="device-picker-item-warning">${escapeHtml(warning)}</span>` : ""}
              </div>
              <div class="device-picker-item-actions">${buttonMarkup}</div>
            </li>
          `;
        }).join("");

        for (const button of devicePickerList.querySelectorAll("[data-device-select]")) {
          button.addEventListener("click", () => {
            const selectedKey = button.dataset.deviceSelect;
            const candidate = candidates.find((item) => getDeviceKey(item) === selectedKey);
            if (candidate) {
              void saveDeviceBinding(candidate);
            }
          });
        }
      }
    }

    renderCandidateEvolution(snapshot);

    const shouldForceOpen = forceDevicePickerOpen || (!!snapshot && snapshot.requiresSelection && !devicePickerDismissed);
    setDevicePickerVisible(shouldForceOpen);
  }

  async function loadDeviceBinding() {
    const response = await apiFetch("/api/device-binding", {
      cache: "no-store",
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const snapshot = await response.json();
    renderDeviceBinding(snapshot);
    return snapshot;
  }

  async function saveDeviceBinding(candidate) {
    setStatus("Saving selected device...", "");

    try {
      const response = await apiFetch("/api/device-binding", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ selectedDevice: buildSelectedDevicePayload(candidate) })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const snapshot = await response.json();
      forceDevicePickerOpen = false;
      devicePickerDismissed = false;
      renderDeviceBinding(snapshot);
      setStatus("Selected device saved.", "success");
    } catch (error) {
      console.error(error);
      setStatus("Could not save the selected device.", "error");
    }
  }

  async function clearDeviceBinding() {
    setStatus("Clearing selected device...", "");

    try {
      const response = await apiFetch("/api/device-binding", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ clear: true })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const snapshot = await response.json();
      forceDevicePickerOpen = true;
      devicePickerDismissed = false;
      renderDeviceBinding(snapshot);
      setStatus("Device binding cleared.", "success");
    } catch (error) {
      console.error(error);
      setStatus("Could not clear the selected device.", "error");
    }
  }

  async function clearSavedData() {
    setBusy(true, "Clearing saved Clicky data...", { showOverlay: false });
    setStatus("Clearing saved data...");

    try {
      const response = await apiFetch("/api/reset-all", {
        method: "POST",
        headers: {
          Accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      const settings = payload && payload.settings ? payload.settings : defaults;
      writeForm(settings);
      forceDevicePickerOpen = true;
      devicePickerDismissed = false;
      renderDeviceBinding(payload && payload.binding ? payload.binding : { helperRunning: false, requiresSelection: true, candidates: [] });
      if (developerMode) {
        await loadInputTrace();
      }
      setStatus("Saved settings and selected input cleared.", "success");
    } catch (error) {
      console.error(error);
      setStatus("Could not clear saved Clicky data.", "error");
    } finally {
      setBusy(false, "", { showOverlay: false });
    }
  }

  function stopCaptureBinding() {
    if (capturePollTimer) {
      window.clearInterval(capturePollTimer);
      capturePollTimer = null;
    }

    if (captureTimeout) {
      window.clearTimeout(captureTimeout);
      captureTimeout = null;
    }

    captureSession = null;
  }

  async function pollCaptureBinding() {
    if (!captureSession) {
      return;
    }

    try {
      const snapshot = await fetchInputEventsSnapshot();
      const events = Array.isArray(snapshot.events) ? snapshot.events : [];

      for (const event of events) {
        const timestamp = Date.parse(event.occurredAtUtc || "");
        if (!Number.isFinite(timestamp) || timestamp < captureSession.startedAt) {
          continue;
        }

        const eventKey = `${event.occurredAtUtc}|${event.button}|${getDeviceKey(event)}|${event.source || ""}`;
        if (captureSession.processedEventKeys.has(eventKey)) {
          continue;
        }

        captureSession.processedEventKeys.add(eventKey);
        captureSession.totalClicks += 1;

        const candidateKey = getDeviceKey(event);
        const sample = captureSession.candidates.get(candidateKey) || {
          count: 0,
          candidate: {
            deviceLabel: event.deviceLabel,
            devicePath: event.devicePath,
            vendorId: event.vendorId,
            productId: event.productId,
            connectionType: event.connectionType,
            isMxMaster4: event.isMxMaster4,
            sourceKey: candidateKey
          }
        };

        sample.count += 1;
        captureSession.candidates.set(candidateKey, sample);
      }

      if (captureSession.totalClicks >= 6) {
        await finishCaptureBinding();
      } else if (deviceBindingStatusVisible()) {
        renderDeviceBinding(deviceBindingSnapshot || { helperRunning: true, requiresSelection: true, candidates: [] });
      }
    } catch (error) {
      console.error(error);
    }
  }

  function deviceBindingStatusVisible() {
    return !!devicePickerStatus;
  }

  async function finishCaptureBinding() {
    if (!captureSession) {
      return;
    }

    const completedCapture = captureSession;
    stopCaptureBinding();

    try {
      const binding = await loadDeviceBinding();
      const ranked = Array.from(completedCapture.candidates.values()).sort((left, right) => right.count - left.count);
      const winner = ranked[0];
      const runnerUp = ranked[1];

      if (!winner || winner.count < 2 || (runnerUp && winner.count === runnerUp.count)) {
        setStatus("Capture did not produce a clear winner. Review the list and choose manually.", "error");
        forceDevicePickerOpen = true;
        devicePickerDismissed = false;
        renderDeviceBinding(binding);
        return;
      }

      const candidate = findCandidateByKey(binding.candidates, getDeviceKey(winner.candidate)) || winner.candidate;
      await saveDeviceBinding(candidate);
      setStatus(`Captured and selected ${candidate.deviceLabel || "the target device"}.`, "success");
    } catch (error) {
      console.error(error);
      setStatus("Could not finish capture mode.", "error");
    }
  }

  async function startCaptureBinding() {
    stopCaptureBinding();
    forceDevicePickerOpen = true;
    devicePickerDismissed = false;
    setDevicePickerVisible(true);
    await loadDeviceBinding();
    captureSession = {
      startedAt: Date.now(),
      processedEventKeys: new Set(),
      candidates: new Map(),
      totalClicks: 0
    };
    setStatus("Capture started. Click only the target device 5 to 10 times.", "");
    renderDeviceBinding(deviceBindingSnapshot || { helperRunning: true, requiresSelection: true, candidates: [] });
    capturePollTimer = window.setInterval(() => {
      void pollCaptureBinding();
    }, 450);
    captureTimeout = window.setTimeout(() => {
      void finishCaptureBinding();
    }, 8000);
  }

  function stopSelectedDeviceTest() {
    if (testPollTimer) {
      window.clearInterval(testPollTimer);
      testPollTimer = null;
    }

    if (testTimeout) {
      window.clearTimeout(testTimeout);
      testTimeout = null;
    }

    testSession = null;
  }

  async function pollSelectedDeviceTest() {
    if (!testSession) {
      return;
    }

    try {
      const snapshot = await fetchInputEventsSnapshot();
      const events = Array.isArray(snapshot.events) ? snapshot.events : [];

      for (const event of events) {
        const timestamp = Date.parse(event.occurredAtUtc || "");
        if (!Number.isFinite(timestamp) || timestamp < testSession.startedAt) {
          continue;
        }

        const eventKey = `${event.occurredAtUtc}|${event.button}|${getDeviceKey(event)}|${event.source || ""}`;
        if (testSession.processedEventKeys.has(eventKey)) {
          continue;
        }

        testSession.processedEventKeys.add(eventKey);

        if (event.allowedForHaptics) {
          stopSelectedDeviceTest();
          setStatus(`Test passed. ${event.deviceLabel || "Selected device"} was recognized correctly.`, "success");
          renderDeviceBinding(deviceBindingSnapshot || { helperRunning: true, requiresSelection: false, candidates: [] });
          return;
        }
      }
    } catch (error) {
      console.error(error);
    }
  }

  async function startSelectedDeviceTest() {
    if (!deviceBindingSnapshot || !deviceBindingSnapshot.selectedDevice) {
      setStatus("Select a device first before testing it.", "error");
      return;
    }

    stopSelectedDeviceTest();
    testSession = {
      startedAt: Date.now(),
      processedEventKeys: new Set()
    };
    forceDevicePickerOpen = true;
    devicePickerDismissed = false;
    await loadDeviceBinding();
    setStatus("Test started. Click the selected device once now.", "");
    renderDeviceBinding(deviceBindingSnapshot);
    testPollTimer = window.setInterval(() => {
      void pollSelectedDeviceTest();
    }, 450);
    testTimeout = window.setTimeout(() => {
      stopSelectedDeviceTest();
      setStatus("Test timed out. Clicks from the selected device were not confirmed.", "error");
      renderDeviceBinding(deviceBindingSnapshot || { helperRunning: true, requiresSelection: false, candidates: [] });
    }, 6000);
  }

  function startDeviceBindingPolling() {
    if (deviceBindingPollTimer) {
      return;
    }

    deviceBindingPollTimer = window.setInterval(() => {
      if (devicePickerModal && !devicePickerModal.hidden) {
        void loadDeviceBinding().catch((error) => console.error(error));
      }
    }, 1200);
  }

  async function loadDiagnostics() {
    if (!developerMode) {
      return;
    }

    try {
      const response = await apiFetch("/api/diagnostics", {
        cache: "no-store",
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const snapshot = await response.json();
      setDiagnosticValue(diagnostics.bridge, snapshot.bridgeBaseUrl ? "Reachable" : "Unavailable", snapshot.bridgeBaseUrl ? "good" : "bad");
      setDiagnosticValue(diagnostics.hook, snapshot.mouseHookActive ? "Active" : "Inactive", snapshot.mouseHookActive ? "good" : "bad");
      setDiagnosticValue(diagnostics.inputMode, snapshot.inputMode || "Unknown", "muted");
      setDiagnosticValue(diagnostics.runtime, snapshot.runtime || "Unknown", "muted");
      setDiagnosticValue(diagnostics.waveforms, String(snapshot.waveformCount || 0), "muted");
      setDiagnosticValue(
        diagnostics.loadedAt,
        snapshot.loadedAtUtc ? new Date(snapshot.loadedAtUtc).toLocaleString() : "Unknown",
        "muted"
      );
    } catch (error) {
      console.error(error);
      setDiagnosticValue(diagnostics.bridge, "Unavailable", "bad");
      setDiagnosticValue(diagnostics.hook, "Unavailable", "bad");
      setDiagnosticValue(diagnostics.inputMode, "Unavailable", "bad");
      setDiagnosticValue(diagnostics.runtime, "Unavailable", "bad");
      setDiagnosticValue(diagnostics.waveforms, "Unavailable", "bad");
      setDiagnosticValue(diagnostics.loadedAt, "Unavailable", "bad");
    }
  }

  function renderInputTrace(snapshot) {
    if (!inputTraceList || !inputTraceSummary) {
      return;
    }

    const events = Array.isArray(snapshot.events) ? snapshot.events : [];
    if (!events.length) {
      inputTraceSummary.textContent = snapshot.helperRunning
        ? "Mouse input is active. Click different devices to compare them."
        : "Mouse input is not active right now.";
      inputTraceList.innerHTML = '<li class="input-trace-empty">No click events captured yet.</li>';
      return;
    }

    const lastSeenText = snapshot.lastInputEventUtc
      ? new Date(snapshot.lastInputEventUtc).toLocaleTimeString()
      : "Unknown";
    inputTraceSummary.textContent = `${snapshot.totalRecorded || events.length} events recorded. Last seen ${lastSeenText}.`;
    inputTraceList.innerHTML = events.map((event) => {
      const toneClass = event.allowedForHaptics ? "is-allowed" : "is-blocked";
      const meta = [
        event.button,
        event.connectionType || "",
        event.vendorId && event.productId ? `${event.vendorId}:${event.productId}` : ""
      ]
        .filter(Boolean)
        .join(" - ");
      return `
        <li class="input-trace-item ${toneClass}">
          <div class="input-trace-main">
            <strong>${escapeHtml(event.deviceLabel || "Unknown device")}</strong>
            <span>${escapeHtml(meta || "Unknown button")}</span>
          </div>
          <div class="input-trace-side">
            <span>${event.allowedForHaptics ? "Allowed" : "Ignored"}</span>
            <code>${escapeHtml(event.devicePath || "No device path")}</code>
          </div>
        </li>
      `;
    }).join("");
  }

  async function loadInputTrace() {
    if (!developerMode || !inputTraceList) {
      return;
    }

    try {
      const snapshot = await fetchInputEventsSnapshot();
      renderInputTrace(snapshot);
    } catch (error) {
      console.error(error);
      inputTraceSummary.textContent = "Could not load click trace.";
      inputTraceList.innerHTML = '<li class="input-trace-empty">No input data available.</li>';
    }
  }

  function startDeveloperPolling() {
    if (!developerMode || developerPollTimer) {
      return;
    }

    developerPollTimer = window.setInterval(() => {
      void loadDiagnostics();
      void loadInputTrace();
    }, 1000);
  }

  async function checkHealth() {
    try {
      const response = await apiFetch("/health", {
        cache: "no-store",
        headers: { Accept: "text/plain" }
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      setConnectionState(true, "Connected locally");
      void loadDiagnostics();
      void loadInputTrace();
      return true;
    } catch (error) {
      console.error(error);
    }

    setConnectionState(false, "Open Clicky in Options+");
    setDiagnosticValue(diagnostics.bridge, "Unavailable", "bad");
    setDiagnosticValue(diagnostics.hook, "Unavailable", "bad");
    setDiagnosticValue(diagnostics.inputMode, "Unavailable", "bad");
    setDiagnosticValue(diagnostics.runtime, "Unavailable", "bad");
    setDiagnosticValue(diagnostics.waveforms, "Unavailable", "bad");
    setDiagnosticValue(diagnostics.loadedAt, "Unavailable", "bad");

    if (inputTraceSummary && inputTraceList) {
      inputTraceSummary.textContent = "Local bridge is unavailable.";
      inputTraceList.innerHTML = '<li class="input-trace-empty">No input data available.</li>';
    }

    return false;
  }

  async function loadSettings() {
    setInitialLoading(true);
    setBusy(true, "Loading settings...");
    setStatus("Loading...");

    const isHealthy = await checkHealth();
    if (!isHealthy) {
      setStatus("Clicky is not available right now.", "error");
      setInitialLoading(false);
      setBusy(false, "", { showOverlay: false });
      return;
    }

    try {
      const response = await apiFetch("/api/settings", {
        cache: "no-store",
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const settings = await response.json();
      writeForm(settings);
      await loadDeviceBinding();
      startDeviceBindingPolling();
      setStatus("Ready.", "success");
    } catch (error) {
      console.error(error);
      setStatus("Could not load settings.", "error");
    } finally {
      setInitialLoading(false);
      setBusy(false, "", { showOverlay: false });
    }
  }

  async function saveSettings(settings) {
    setBusy(true, "Saving settings...", { showOverlay: false });
    setStatus("Saving...");

    try {
      const response = await apiFetch("/api/settings", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(settings)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const saved = await response.json();
      writeForm(saved);
      setStatus("Saved.", "success");
      setConnectionState(true, "Connected locally");
    } catch (error) {
      console.error(error);
      setStatus("Could not save settings.", "error");
      setConnectionState(false, "Open Clicky in Options+");
    } finally {
      setBusy(false, "", { showOverlay: false });
    }
  }

  async function previewWaveform(waveform) {
    setBusy(true, "Playing preview...", { showOverlay: false });
    setStatus("Playing...");

    try {
      const response = await apiFetch("/api/preview", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ waveform })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      setStatus("Preview played.", "success");
      setConnectionState(true, "Connected locally");
    } catch (error) {
      console.error(error);
      setStatus("Could not play preview.", "error");
      setConnectionState(false, "Open Clicky in Options+");
    } finally {
      setBusy(false, "", { showOverlay: false });
    }
  }

  async function applyPreset(presetId) {
    const preset = presets[presetId];
    if (!preset) {
      return;
    }

    const settings = cloneSettings(preset);
    writeForm(settings);
    await saveSettings(settings);
    setStatus(`Preset applied: ${presetId.replace("_", " ")}.`, "success");
  }

  function exportSettings() {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: readForm()
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "clicky-settings.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus("Settings exported.", "success");
  }

  async function importSettingsFromFile(file) {
    if (!file) {
      return;
    }

    const text = await file.text();
    const parsed = JSON.parse(text);
    const incoming = parsed.settings ? parsed.settings : parsed;
    const settings = cloneSettings(incoming);
    writeForm(settings);
    await saveSettings(settings);
    setStatus("Settings imported.", "success");
  }

  if (saveButton) {
    saveButton.addEventListener("click", () => {
      void saveSettings(readForm());
    });
  }

  if (resetButton) {
    resetButton.addEventListener("click", () => {
      writeForm(defaults);
      void saveSettings(defaults);
    });
  }

  if (previewButton && controls.previewWaveform) {
    previewButton.addEventListener("click", () => {
      void previewWaveform(controls.previewWaveform.value);
    });
  }

  if (exportButton) {
    exportButton.addEventListener("click", exportSettings);
  }

  if (importButton && importFileInput) {
    importButton.addEventListener("click", () => importFileInput.click());
    importFileInput.addEventListener("change", async () => {
      try {
        await importSettingsFromFile(importFileInput.files && importFileInput.files[0]);
      } catch (error) {
        console.error(error);
        setStatus("Could not import settings.", "error");
      } finally {
        importFileInput.value = "";
      }
    });
  }

  if (refreshDiagnosticsButton) {
    refreshDiagnosticsButton.addEventListener("click", () => {
      void loadDiagnostics();
      void loadInputTrace();
    });
  }

  if (changeDeviceButton) {
    changeDeviceButton.addEventListener("click", () => {
      forceDevicePickerOpen = true;
      devicePickerDismissed = false;
      renderDeviceBinding(deviceBindingSnapshot || { helperRunning: false, requiresSelection: true, candidates: [] });
      void loadDeviceBinding().catch((error) => console.error(error));
    });
  }

  if (openDevicePickerButton) {
    openDevicePickerButton.addEventListener("click", () => {
      forceDevicePickerOpen = true;
      devicePickerDismissed = false;
      renderDeviceBinding(deviceBindingSnapshot || { helperRunning: false, requiresSelection: true, candidates: [] });
      void loadDeviceBinding().catch((error) => console.error(error));
    });
  }

  if (clearSavedDataButton) {
    clearSavedDataButton.addEventListener("click", () => {
      void clearSavedData();
    });
  }

  if (captureDeviceButton) {
    captureDeviceButton.addEventListener("click", () => {
      void startCaptureBinding();
    });
  }

  if (captureDeviceButtonModal) {
    captureDeviceButtonModal.addEventListener("click", () => {
      void startCaptureBinding();
    });
  }

  if (testSelectedDeviceButton) {
    testSelectedDeviceButton.addEventListener("click", () => {
      void startSelectedDeviceTest();
    });
  }

  if (bindingStrategySelect) {
    bindingStrategySelect.addEventListener("change", () => {
      setBindingStrategy(bindingStrategySelect.value);
      if (deviceBindingSnapshot && deviceBindingSnapshot.selectedDevice) {
        void saveDeviceBinding(deviceBindingSnapshot.selectedDevice);
      }
    });
  }

  if (refreshDevicePickerButton) {
    refreshDevicePickerButton.addEventListener("click", () => {
      void loadDeviceBinding().catch((error) => console.error(error));
    });
  }

  if (clearDeviceBindingButton) {
    clearDeviceBindingButton.addEventListener("click", () => {
      void clearDeviceBinding();
    });
  }

  if (closeDevicePickerButton) {
    closeDevicePickerButton.addEventListener("click", () => {
      stopCaptureBinding();
      stopSelectedDeviceTest();
      forceDevicePickerOpen = false;
      devicePickerDismissed = true;
      setDevicePickerVisible(false);
    });
  }

  if (devicePickerModal) {
    devicePickerModal.addEventListener("click", (event) => {
      if (event.target === devicePickerModal) {
        stopCaptureBinding();
        stopSelectedDeviceTest();
        forceDevicePickerOpen = false;
        devicePickerDismissed = true;
        setDevicePickerVisible(false);
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && devicePickerModal && !devicePickerModal.hidden) {
      stopCaptureBinding();
      stopSelectedDeviceTest();
      forceDevicePickerOpen = false;
      devicePickerDismissed = true;
      setDevicePickerVisible(false);
    }
  });

  for (const id of toggleIds) {
    if (controls[id]) {
      controls[id].addEventListener("change", syncToggleLabels);
    }
  }

  for (const button of presetButtons) {
    button.addEventListener("click", () => {
      void applyPreset(button.dataset.presetId);
    });
  }

  for (const button of previewButtons) {
    button.addEventListener("click", () => {
      const targetId = button.dataset.previewTarget;
      if (targetId && controls[targetId]) {
        void previewWaveform(controls[targetId].value);
      }
    });
  }

  syncToggleLabels();
  startDeveloperPolling();
  void loadSettings();
})();

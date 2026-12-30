import Cocoa
import WebKit
import UniformTypeIdentifiers

private enum GlaukaMacEditScript {
    // Keep this text identical to apps/macos/native/mac-edit.js.
    static let source = #"""
(function (root) {
  'use strict';
  var modalIds = ['flash-modal', 'ai-settings-modal', 'ai-preview-modal', 'nm54-illustration-modal', 'nm62-assets', 'paste-modal', 'nm-decision-overlay', 'nm67-notes-overlay', 'nm6-plan-modal'];
  var skipTypes = { button: 1, checkbox: 1, color: 1, file: 1, hidden: 1, image: 1, radio: 1, range: 1, reset: 1, submit: 1 };

  function isEditingField(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    if (typeof el.closest !== 'function') return false;
    var node = el.closest('textarea, input, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]');
    if (!node) return false;
    if (typeof node.matches === 'function' && node.matches('input')) {
      var type = String(node.getAttribute('type') || 'text').toLowerCase();
      if (skipTypes[type]) return false;
    }
    if (node.disabled || node.readOnly) return false;
    return true;
  }

  function isBlocked(doc, el) {
    if (el && typeof el.closest === 'function' && el.closest('[role="dialog"],.nm-creative-shade,#nm-drawing-toolbar,#nm-ai-studio,#nm-knowledge-panel')) return true;
    if (!doc || typeof doc.getElementById !== 'function') return false;
    return modalIds.some(function (id) {
      var node = doc.getElementById(id);
      return !!(node && !node.hidden && !(node.classList && node.classList.contains('hidden')));
    });
  }

  function reportState(doc) {
    var el = doc && doc.activeElement;
    return { editing: isEditingField(el), blocked: isBlocked(doc, el) };
  }

  function pasteImage(app, encoded) {
    if (!encoded || !app.io || typeof app.io.attachImageFileToNode !== 'function' || typeof root.atob !== 'function' || typeof root.File !== 'function') return false;
    var binary = root.atob(encoded);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    var file = new root.File([bytes], 'clipboard.png', { type: 'image/png' });
    var selectedImage = app.state && app.state.selectedImageId;
    app.io.attachImageFileToNode(file, selectedImage ? null : (app.state && app.state.selectedNodeId));
    return true;
  }

  function paste(app, request) {
    if (request && request.image && pasteImage(app, request.image)) return 'paste-image';
    var text = String((request && request.text) || '');
    if (app.internalClipboard && (!text || text === app._clipboardPlain)) {
      app.pasteSelection();
      return 'paste-internal';
    }
    if (text && typeof app.nm66PasteOutline === 'function') {
      try {
        app.nm66PasteOutline(text, String((request && request.html) || ''));
        return 'paste-text';
      } catch (error) {
        if (typeof app.showToast === 'function') app.showToast(String(error && error.message || error), 'INCOLLA');
        return 'paste-error';
      }
    }
    if (typeof app.pasteSelection === 'function') {
      app.pasteSelection();
      return 'paste-internal';
    }
    return 'ignored';
  }

  function zoom(app, name, doc) {
    var el = doc && doc.activeElement;
    if (isBlocked(doc, el)) return 'ignored';
    if (isEditingField(el) && el.id !== 'inline-editor-input') return 'ignored';
    if (el && typeof el.closest === 'function' && el.closest('select')) return 'ignored';
    var overlay = doc && typeof doc.getElementById === 'function' ? doc.getElementById('nm-view-overlay') : null;
    if (overlay && !overlay.hidden) {
      var dual = doc.getElementById('nm-dual-pane');
      var inDual = !!(dual && !dual.hidden && el && typeof dual.contains === 'function' && dual.contains(el));
      if (inDual) {
        if (name === 'zoomIn') { var di = doc.getElementById('nm-dual-zoom-in'); if (di) di.click(); return name; }
        if (name === 'zoomOut') { var doBtn = doc.getElementById('nm-dual-zoom-out'); if (doBtn) doBtn.click(); return name; }
        if (name === 'fitMap') { var df = doc.getElementById('nm-dual-fit'); if (df) df.click(); return name; }
        if (name === 'zoomReset') {
          var target = doc.getElementById('nm-dual-scroller') || dual;
          if (target && typeof root.KeyboardEvent === 'function' && typeof target.dispatchEvent === 'function') {
            target.dispatchEvent(new root.KeyboardEvent('keydown', { key: '0', metaKey: true, bubbles: true, cancelable: true }));
          }
          return name;
        }
      }
      var inOverlay = !!(el && typeof overlay.contains === 'function' && overlay.contains(el));
      var viewMode = app && app.state && app.state.root && app.state.root.viewMode;
      if (inOverlay || (viewMode && viewMode !== 'mindmap')) {
        var map = { zoomIn: 'nm-view-zoom-in', zoomOut: 'nm-view-zoom-out', zoomReset: 'nm-view-zoom-reset', fitMap: 'nm-view-zoom-fit' };
        var btn = doc.getElementById(map[name]);
        if (btn) btn.click();
        return name;
      }
    }
    if (!app) return 'ignored';
    if (app._nmCameraDynamics && typeof app._nmCameraDynamics.cancel === 'function') app._nmCameraDynamics.cancel('zoom');
    if (name === 'zoomIn' && typeof app.zoomAt === 'function') { app.zoomAt(1.16); return name; }
    if (name === 'zoomOut' && typeof app.zoomAt === 'function') { app.zoomAt(1 / 1.16); return name; }
    if (name === 'zoomReset' && typeof app.zoomAt === 'function' && app.renderer && app.renderer.camera && app.renderer.camera.zoom > 0) {
      app.zoomAt(1 / app.renderer.camera.zoom);
      return name;
    }
    if (name === 'fitMap') {
      var fit = app.fitWholeMap || app.fitToScreen;
      if (typeof fit === 'function') { fit.call(app); return name; }
    }
    return 'ignored';
  }

  function command(app, request, doc) {
    var el = doc && doc.activeElement;
    var name = String(request && request.name || '');
    if (name === 'zoomIn' || name === 'zoomOut' || name === 'zoomReset' || name === 'fitMap') return zoom(app, name, doc);
    // Focus can move after the native side last heard about it. Tell the
    // Mac host to use the real text responder instead of dropping the key.
    if (isEditingField(el)) return 'editing';
    if (isBlocked(doc, el)) return (name === 'copy' || name === 'selectAll') ? 'editing' : 'ignored';
    if (!app) return 'ignored';
    if (name === 'copy' && typeof app.copySelection === 'function') { app.copySelection(); return 'copy'; }
    if (name === 'cut' && typeof app.cutSelection === 'function') { app.cutSelection(); return 'cut'; }
    if (name === 'selectAll' && typeof app.selectAllBranches === 'function') { app.selectAllBranches(); return 'selectAll'; }
    if (name === 'undo') {
      if (request && request.shift) { if (typeof app.redo === 'function') app.redo(); return 'redo'; }
      if (typeof app.undo === 'function') app.undo();
      return 'undo';
    }
    if (name === 'paste') return paste(app, request);
    return 'ignored';
  }

  function install(doc) {
    function post() {
      var state = reportState(doc);
      root.__glaukaEditState = state;
      try { root.webkit.messageHandlers.neuromapEditState.postMessage(state); } catch (error) {}
    }
    doc.addEventListener('focusin', post, true);
    doc.addEventListener('focusout', post, true);
    root.GlaukaMacEdit.command = function (request) { return command(root.neuroMapApp, request, doc); };
    post();
  }

  root.GlaukaMacEdit = { command: command, isEditingField: isEditingField, isBlocked: isBlocked, reportState: reportState, install: install };
  if (root.document && typeof root.document.addEventListener === 'function') install(root.document);
})(typeof globalThis !== 'undefined' ? globalThis : this);
"""#
}

// Native messages must work before the backend or web interface is available.
private enum GlaukaNativeLanguage {
    static let supported: Set<String> = ["it", "en", "de", "es", "fr", "pt", "ar", "zh-CN"]
    static func normalize(_ value: String) -> String {
        let base = value.lowercased().split(whereSeparator: { $0 == "-" || $0 == "_" }).first.map(String.init) ?? "en"
        if base == "zh" { return "zh-CN" }
        return supported.contains(base) ? base : "en"
    }
    static let system = normalize(Locale.preferredLanguages.first ?? "en")
    static var current: String {
        guard let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return system }
        // The public edition retains its historical preferences; private
        // Developer copies use the isolated backend directory and WebKit ID.
        let relative = Bundle.main.bundleIdentifier?.hasSuffix(".developer") == true
            ? "NeuroMap Architect/Developer/ui-locale.json"
            : "NeuroMap Architect/ui-locale.json"
        let file = directory.appendingPathComponent(relative)
        guard let size = try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize, size <= 512,
              let data = try? Data(contentsOf: file),
              let value = try? JSONSerialization.jsonObject(with: data) as? [String: String],
              let code = value["locale"], supported.contains(code) else { return system }
        return code
    }
    static let messages: [String: [String: String]] = {
        guard let file = Bundle.main.url(forResource: "NativeMessages", withExtension: "json"),
              let data = try? Data(contentsOf: file),
              let value = try? JSONSerialization.jsonObject(with: data) as? [String: [String: String]] else { return [:] }
        return value
    }()
    static func text(_ key: String) -> String { messages[current]?[key] ?? messages["en"]?[key] ?? "Glauka" }
}

final class GlaukaWindowController: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, NSWindowDelegate {
    weak var delegate: AppDelegate?
    let window: NSWindow
    let web: WKWebView
    let slot: String
    let isPrimary: Bool
    var closeAllowed = false
    var closeInProgress = false
    var closeAttempt = 0
    var closeTimeout: DispatchWorkItem?
    var closeRecoveryAlertOpen = false
    var pageEditingText = false
    var pageShortcutBlocked = false
    var startupComplete = false
    private(set) var isClosed = false
    private var closeTask: Task<Void, Never>?
    private var recoveryAlertOpen = false
    private var terminationCompletion: ((Bool) -> Void)?

    init(delegate: AppDelegate, url: URL, slot: String, isPrimary: Bool, cascadeFrom sourceWindow: NSWindow?) {
        self.delegate = delegate
        self.slot = slot
        self.isPrimary = isPrimary
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController.addUserScript(WKUserScript(
            source: GlaukaMacEditScript.source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let web = WKWebView(frame: .zero, configuration: config)
        web.allowsMagnification = false
        web.underPageBackgroundColor = NSColor.windowBackgroundColor
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1360, height: 840),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        // Do not label the production application as a private Developer build.
        let version = (Bundle.main.object(forInfoDictionaryKey: "GlaukaReleaseVersion") as? String)
            ?? (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? ""
        let editionTitle = Bundle.main.bundleIdentifier?.hasSuffix(".developer") == true
            ? "Glauka Developer" : "Glauka"
        window.title = version.isEmpty ? editionTitle : editionTitle + " — " + version
        // Inherit the user's macOS appearance; the web canvas manages its own theme.
        window.colorSpace = NSColorSpace.sRGB
        window.minSize = NSSize(width: 720, height: 500)
        window.contentView = web
        self.window = window
        self.web = web
        super.init()
        config.userContentController.add(self, name: "neuromapClipboard")
        config.userContentController.add(self, name: "neuromapOpenURL")
        config.userContentController.add(self, name: "neuromapEditState")
        config.userContentController.add(self, name: "neuromapNewWindow")
        web.navigationDelegate = self
        web.uiDelegate = self
        window.delegate = self
        if let anchor = sourceWindow {
            var frame = anchor.frame
            frame.origin.x += 28
            frame.origin.y -= 28
            if let screenFrame = (anchor.screen ?? NSScreen.main)?.visibleFrame {
                if frame.maxX > screenFrame.maxX { frame.origin.x = screenFrame.minX + 28 }
                if frame.origin.x < screenFrame.minX { frame.origin.x = screenFrame.minX }
                if frame.minY < screenFrame.minY { frame.origin.y = max(screenFrame.minY, screenFrame.maxY - frame.height - 28) }
                if frame.maxY > screenFrame.maxY { frame.origin.y = max(screenFrame.minY, screenFrame.maxY - frame.height) }
            }
            window.setFrameOrigin(frame.origin)
        } else {
            window.center()
        }
        window.makeKeyAndOrderFront(nil)
        web.load(URLRequest(url: url))
    }

    private func trustedPage(_ candidate: URL?) -> Bool {
        delegate?.trustedPage(candidate) ?? false
    }

    func nativeTextFocused() -> Bool { !isClosed && window.firstResponder is NSText }

    func runEditorCommand(_ command: String) {
        guard !isClosed, trustedPage(web.url) else { return }
        web.evaluateJavaScript(command, completionHandler: nil)
    }

    func showWebRecovery(_ reason: String) {
        guard !isClosed, !recoveryAlertOpen else { return }
        recoveryAlertOpen = true
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = GlaukaNativeLanguage.text("webFailure")
        alert.informativeText = reason + "\n" + GlaukaNativeLanguage.text("recoveryHint")
        alert.addButton(withTitle: GlaukaNativeLanguage.text("retry"))
        alert.addButton(withTitle: GlaukaNativeLanguage.text("close"))
        let selection = alert.runModal()
        recoveryAlertOpen = false
        guard !isClosed else { return }
        if selection == .alertFirstButtonReturn {
            web.reload()
        } else {
            closeAllowed = true
            DispatchQueue.main.async { [weak self] in
                guard let self = self, !self.isClosed else { return }
                self.window.close()
            }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard !isClosed else { return }
        startupComplete = true
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard !isClosed else { return }
        showWebRecovery(GlaukaNativeLanguage.text("webCrash"))
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard !isClosed else { return }
        let cause = error as NSError
        if cause.domain == NSURLErrorDomain && cause.code == NSURLErrorCancelled { return }
        showWebRecovery(cause.localizedDescription)
    }

    @available(macOS 12.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        guard origin.protocol == "http", origin.host == "127.0.0.1", frame.isMainFrame, type == .microphone,
              trustedPage(frame.request.url), let trusted = delegate?.currentTrustedOrigin, origin.port == trusted.port else { decisionHandler(.deny); return }
        decisionHandler(.prompt)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // Never bypass host isolation for subframes. Only same-origin
        // application pages and their locally generated blob previews may load.
        // CSP remains defense in depth, not the sole authorization boundary.
        if navigationAction.targetFrame?.isMainFrame == false {
            guard let requested = navigationAction.request.url else { decisionHandler(.cancel); return }
            let blobOrigin = requested.scheme == "blob"
                ? URL(string: String(requested.absoluteString.dropFirst("blob:".count))) : nil
            if trustedPage(requested) || (requested.absoluteString == "about:blank") ||
               (blobOrigin != nil && trustedPage(blobOrigin)) {
                decisionHandler(.allow)
            } else { decisionHandler(.cancel) }
            return
        }
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        if trustedPage(url) { decisionHandler(.allow); return }
        // Only explicit user clicks can open public web links in the default browser.
        // Never navigate the app to another process on 127.0.0.1 or to file/data/javascript URLs.
        if navigationAction.navigationType == .linkActivated &&
           (url.scheme == "https" || url.scheme == "http") &&
           url.host != "127.0.0.1" && url.host != "localhost" &&
           url.user == nil && url.password == nil {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        // Insert and draw, and every other local file button, depend on this.
        // A hidden display:none input never reaches here; the page shows it first.
        guard trustedPage(webView.url), frame.isMainFrame else { completionHandler(nil); return }
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.resolvesAliases = true
        panel.begin { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = navigationAction.request.url,
              (url.scheme == "https" || url.scheme == "http"),
              let host = url.host, !host.isEmpty, host != "127.0.0.1", host != "localhost",
              url.user == nil, url.password == nil else {
            return nil
        }
        NSWorkspace.shared.open(url)
        return nil
    }

    // The JS Save / Discard / Cancel dialog is still authoritative whenever
    // WebKit responds. If WebKit hangs, never terminate without a native choice.
    private func finishClose(allowed: Bool, attempt: Int) {
        guard !isClosed, closeInProgress, !closeRecoveryAlertOpen, attempt == closeAttempt else { return }
        closeTimeout?.cancel()
        closeTimeout = nil
        closeTask = nil
        closeInProgress = false
        closeAllowed = allowed
        let completion = terminationCompletion
        terminationCompletion = nil
        if let completion = completion {
            completion(allowed)
        } else if allowed {
            DispatchQueue.main.async { [weak self] in
                guard let self = self, !self.isClosed else { return }
                self.window.performClose(nil)
            }
        }
    }

    func offerUnresponsiveClose(attempt: Int) {
        guard !isClosed, closeInProgress, attempt == closeAttempt, !closeRecoveryAlertOpen else { return }
        closeRecoveryAlertOpen = true
        // Invalidate any late web callback while a native answer is required.
        closeAttempt += 1
        closeTimeout?.cancel()
        closeTimeout = nil
        closeTask?.cancel()
        closeTask = nil
        window.makeKeyAndOrderFront(nil)
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = GlaukaNativeLanguage.text("unresponsiveClose")
        alert.informativeText = GlaukaNativeLanguage.text("unsavedCloseWarning")
        alert.addButton(withTitle: GlaukaNativeLanguage.text("stayInApp"))
        alert.addButton(withTitle: GlaukaNativeLanguage.text("forceQuit"))
        let answer = alert.runModal()
        closeRecoveryAlertOpen = false
        closeInProgress = false
        guard !isClosed else {
            let pending = terminationCompletion
            terminationCompletion = nil
            pending?(true)
            return
        }
        let force = answer == .alertSecondButtonReturn
        closeAllowed = force
        let completion = terminationCompletion
        terminationCompletion = nil
        if let completion = completion {
            completion(force)
        } else if force {
            DispatchQueue.main.async { [weak self] in
                guard let self = self, !self.isClosed else { return }
                self.window.performClose(nil)
            }
        }
    }

    func beginClose(completion: ((Bool) -> Void)? = nil) {
        if isClosed {
            completion?(true)
            return
        }
        if closeRecoveryAlertOpen {
            completion?(false)
            return
        }
        if closeInProgress {
            if completion != nil && terminationCompletion == nil {
                terminationCompletion = completion
            }
            // A second Close or Cmd+Q offers an immediate explicit escape.
            offerUnresponsiveClose(attempt: closeAttempt)
            return
        }
        if let completion = completion {
            terminationCompletion = completion
        }
        closeInProgress = true
        closeAttempt += 1
        let attempt = closeAttempt
        let watchdog = DispatchWorkItem { [weak self] in
            self?.offerUnresponsiveClose(attempt: attempt)
        }
        closeTimeout = watchdog
        // Saving a large workspace or interacting with a native Save dialog
        // can take time. Never interrupt it after a short fixed delay.
        DispatchQueue.main.asyncAfter(deadline: .now() + 90, execute: watchdog)
        closeTask?.cancel()
        closeTask = Task { @MainActor [weak self] in
            guard let self = self, !Task.isCancelled, !self.isClosed else { return }
            let allowed: Bool
            do {
                let response = try await self.web.callAsyncJavaScript(
                    "return window.NeuroMapLifecycle ? await window.NeuroMapLifecycle.requestClose() : !window.neuroMapApp",
                    arguments: [:], in: nil, contentWorld: .page)
                allowed = (response as? Bool) == true
            } catch {
                guard !Task.isCancelled, !self.isClosed, self.closeInProgress, attempt == self.closeAttempt,
                      !self.closeRecoveryAlertOpen else { return }
                NSAlert(error: error).runModal()
                self.finishClose(allowed: false, attempt: attempt)
                return
            }
            guard !Task.isCancelled, !self.isClosed else { return }
            self.finishClose(allowed: allowed, attempt: attempt)
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard !isClosed else { return }
        if message.name == "neuromapNewWindow" {
            guard message.frameInfo.isMainFrame, trustedPage(message.frameInfo.request.url) else { return }
            delegate?.openNewWindow(relativeTo: self)
            return
        }
        if message.name == "neuromapOpenURL" {
            guard message.frameInfo.isMainFrame,
                  trustedPage(message.frameInfo.request.url),
                  let text = message.body as? String, text.utf8.count <= 2048,
                  let url = URL(string: text),
                  (url.scheme == "https" || url.scheme == "http"),
                  let host = url.host, !host.isEmpty, host != "127.0.0.1", host != "localhost",
                  url.user == nil, url.password == nil else { return }
            NSWorkspace.shared.open(url)
            return
        }
        if message.name == "neuromapEditState" {
            guard message.frameInfo.isMainFrame, trustedPage(message.frameInfo.request.url),
                  let body = message.body as? [String: Any] else { return }
            pageEditingText = body["editing"] as? Bool ?? false
            pageShortcutBlocked = body["blocked"] as? Bool ?? false
            return
        }
        guard message.frameInfo.isMainFrame, trustedPage(message.frameInfo.request.url),
              let body = message.body as? [String: Any], let id = body["id"] as? String,
              id.range(of: "^clip_[a-fA-F0-9-]{36}$", options: .regularExpression) != nil,
              let kind = body["kind"] as? String else { return }
        var result: [String: Any] = ["id": id]
        if kind == "png", let encoded = body["text"] as? String {
            if NeuroMapClipboard.writePNG(encoded) { result["text"] = "" }
            else { result["error"] = GlaukaNativeLanguage.text("clipboardError") }
        } else if kind == "read" { result["text"] = NeuroMapClipboard.read() }
        else if kind == "write", let text = body["text"] as? String, text.utf8.count <= 6_400_000 {
            if NeuroMapClipboard.write(text) { result["text"] = "" }
            else { result["error"] = GlaukaNativeLanguage.text("clipboardError") }
        } else { result["error"] = GlaukaNativeLanguage.text("clipboardInvalid") }
        guard let data = try? JSONSerialization.data(withJSONObject: result),
              let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.NeuroMapDesktopWorkflow.clipboardReply(" + json + ")", completionHandler: nil)
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if isClosed || closeAllowed { return true }
        beginClose()
        return false
    }

    func windowWillClose(_ notification: Notification) {
        guard !isClosed else { return }
        isClosed = true
        closeTimeout?.cancel()
        closeTimeout = nil
        closeTask?.cancel()
        closeTask = nil
        closeInProgress = false
        closeAttempt += 1
        web.stopLoading()
        let userContent = web.configuration.userContentController
        userContent.removeScriptMessageHandler(forName: "neuromapClipboard")
        userContent.removeScriptMessageHandler(forName: "neuromapOpenURL")
        userContent.removeScriptMessageHandler(forName: "neuromapEditState")
        userContent.removeScriptMessageHandler(forName: "neuromapNewWindow")
        userContent.removeAllUserScripts()
        if #available(macOS 11.0, *) {
            userContent.removeAllScriptMessageHandlers()
        }
        web.navigationDelegate = nil
        web.uiDelegate = nil
        window.delegate = nil
        let pending = terminationCompletion
        terminationCompletion = nil
        if let pending = pending { pending(true) }
        delegate?.windowDidClose(self)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert(); alert.messageText = message; alert.runModal(); completionHandler()
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert(); alert.messageText = message; alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: GlaukaNativeLanguage.text("cancel"))
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert(); alert.messageText = prompt
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: GlaukaNativeLanguage.text("cancel"))
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        completionHandler(alert.runModal() == .alertFirstButtonReturn ? input.stringValue : nil)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var windowControllers: [GlaukaWindowController] = []
    var backend: Process?
    var closeAllowed = false
    var pendingQuit = false
    private var quitQueue: [GlaukaWindowController] = []
    private var trustedOrigin: URL?
    var currentTrustedOrigin: URL? { trustedOrigin }
    private var backendInputPipe: Pipe?
    private var backendInput: FileHandle?
    private let diagnosticsQueue = DispatchQueue(label: "it.glauka.macos.diagnostics", qos: .utility)
    private var backendDiagnosticsBytesWritten = 0
    private var pendingDocumentPaths: [String] = []
    private var documentRequestIDs: [String: String] = [:]
    private var activeDocumentID: String?
    private var documentDeliveryRetryCount = 0
    private var documentDeliveryTimeout: DispatchWorkItem?
    private let documentWriter = DispatchQueue(label: "it.glauka.macos.documents", qos: .utility)
    private var startupComplete = false
    private var startupTimeout: DispatchWorkItem?

    // Only the exact port started by our own backend is a privileged origin.
    func trustedPage(_ candidate: URL?) -> Bool {
        guard let url = candidate, let origin = trustedOrigin else { return false }
        return url.scheme == "http" && url.host == "127.0.0.1" && url.port == origin.port &&
               url.user == nil && url.password == nil
    }
    private func activeWindowController() -> GlaukaWindowController? {
        if let key = NSApp.keyWindow, let match = windowControllers.first(where: { $0.window === key }) { return match }
        if let main = NSApp.mainWindow, let match = windowControllers.first(where: { $0.window === main }) { return match }
        return windowControllers.first(where: { $0.isPrimary }) ?? windowControllers.first
    }
    // Finder may deliver open events before applicationDidFinishLaunching.
    private let supportedDocuments: Set<String> = [
        "gk", "glk", "neuromap", "xmind", "json", "md",
        "markdown", "txt", "opml", "xml"
    ]
    func application(_ sender: NSApplication, openFile filename: String) -> Bool {
        return enqueueDocuments([filename]) > 0
    }
    func application(_ sender: NSApplication, openFiles filenames: [String]) {
        let count = enqueueDocuments(filenames)
        sender.reply(toOpenOrPrint: count > 0 ? .success : .failure)
    }
    @discardableResult
    private func enqueueDocuments(_ filenames: [String]) -> Int {
        var accepted = 0
        var overflow = 0
        for path in filenames {
            let url = URL(fileURLWithPath: path).standardizedFileURL
            guard supportedDocuments.contains(url.pathExtension.lowercased()) else { continue }
            if pendingDocumentPaths.contains(url.path) {
                accepted += 1
                continue
            }
            if pendingDocumentPaths.count >= 64 {
                overflow += 1
                continue
            }
            pendingDocumentPaths.append(url.path)
            accepted += 1
        }
        if overflow > 0 {
            // Tell the user about omitted documents instead of reporting
            // unconditional success when the bounded startup queue is full.
            DispatchQueue.main.async {
                let alert = NSAlert()
                alert.alertStyle = .warning
                alert.messageText = GlaukaNativeLanguage.text("tooManyDocuments")
                alert.informativeText = GlaukaNativeLanguage.text("openInBatches")
                alert.runModal()
            }
        }
        if backend?.isRunning == true,
           accepted > 0,
           !windowControllers.contains(where: { $0.isPrimary }),
           let baseURL = trustedOrigin {
            show(url: baseURL, slot: "primary", isPrimary: true, blank: false, cascadeFrom: activeWindowController())
        }
        flushPendingDocuments()
        if !windowControllers.isEmpty {
            if let primary = windowControllers.first(where: { $0.isPrimary }) {
                primary.window.makeKeyAndOrderFront(nil)
            }
            NSApp.activate(ignoringOtherApps: true)
        }
        return accepted
    }
    private func flushPendingDocuments() {
        guard activeDocumentID == nil,
              let path = pendingDocumentPaths.first,
              let input = backendInput, backend?.isRunning == true else { return }
        // Keep the same ID across retries; Go caches acknowledged IDs so
        // reconnecting after a lost reply never imports the map twice.
        let id = documentRequestIDs[path] ?? UUID().uuidString
        documentRequestIDs[path] = id
        guard let body = try? JSONSerialization.data(withJSONObject: ["id": id, "path": path]) else {
            documentDeliveryFailed(id: nil, reason: "invalid")
            return
        }
        activeDocumentID = id
        // The main thread never writes to a potentially full backend pipe.
        // Keep the queued path until Go positively acknowledges acceptance.
        documentWriter.async { [weak self] in
            do {
                try input.write(contentsOf: body + Data([10]))
            } catch {
                DispatchQueue.main.async { [weak self] in
                    self?.documentDeliveryFailed(id: id, reason: "channel")
                }
            }
        }
        let timer = DispatchWorkItem { [weak self] in
            self?.documentDeliveryFailed(id: id, reason: "timeout")
        }
        documentDeliveryTimeout = timer
        DispatchQueue.main.asyncAfter(deadline: .now() + 15, execute: timer)
    }
    private func documentDeliveryFailed(id: String?, reason: String) {
        guard (id == nil && activeDocumentID == nil) ||
              (id != nil && activeDocumentID == id) else { return }
        documentDeliveryTimeout?.cancel()
        documentDeliveryTimeout = nil
        activeDocumentID = nil
        if reason == "busy" && documentDeliveryRetryCount < 20 {
            documentDeliveryRetryCount += 1
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
                self?.flushPendingDocuments()
            }
            return
        }
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = GlaukaNativeLanguage.text("documentDeliveryFailed")
        alert.informativeText = GlaukaNativeLanguage.text("documentDeliveryHint")
        alert.addButton(withTitle: GlaukaNativeLanguage.text("documentRetry"))
        alert.addButton(withTitle: GlaukaNativeLanguage.text("documentSkip"))
        let answer = alert.runModal()
        documentDeliveryRetryCount = 0
        if answer == .alertSecondButtonReturn && !pendingDocumentPaths.isEmpty {
            let skipped = pendingDocumentPaths.removeFirst()
            documentRequestIDs.removeValue(forKey: skipped)
        }
        // A retry is explicit after a timeout, since Go might have accepted
        // the first request and its acknowledgement alone was interrupted.
        flushPendingDocuments()
    }
    private func receiveDocumentReply(id: String, ok: Bool, reason: String) {
        guard activeDocumentID == id else { return }  // stale/delayed ack
        if ok {
            documentDeliveryTimeout?.cancel()
            documentDeliveryTimeout = nil
            activeDocumentID = nil
            documentDeliveryRetryCount = 0
            if !pendingDocumentPaths.isEmpty {
                let accepted = pendingDocumentPaths.removeFirst()
                documentRequestIDs.removeValue(forKey: accepted)
            }
            flushPendingDocuments()
        } else {
            documentDeliveryFailed(id: id, reason: reason)
        }
    }
    private func backendDiagnosticsLogURL() -> URL? {
        let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
        let subpath = Bundle.main.bundleIdentifier?.hasSuffix(".developer") == true
            ? "NeuroMap Architect/Developer/diagnostics"
            : "NeuroMap Architect/diagnostics"
        return directory?.appendingPathComponent(subpath).appendingPathComponent("backend.stderr.log")
    }
    private func resetBackendDiagnosticsLog() {
        guard let file = backendDiagnosticsLogURL() else { return }
        diagnosticsQueue.async { [weak self] in
            guard let self = self else { return }
            self.backendDiagnosticsBytesWritten = 0
            do {
                try FileManager.default.createDirectory(at: file.deletingLastPathComponent(),
                    withIntermediateDirectories: true,
                    attributes: [.posixPermissions: 0o700])
                FileManager.default.createFile(atPath: file.path, contents: nil,
                    attributes: [.posixPermissions: 0o600])
                try FileManager.default.setAttributes([.posixPermissions: 0o600],
                    ofItemAtPath: file.path)
                let handle = try FileHandle(forWritingTo: file)
                defer { try? handle.close() }
                handle.truncateFile(atOffset: 0)
            } catch {}
        }
    }
    private func appendBackendDiagnosticLine(_ line: String) {
        guard let file = backendDiagnosticsLogURL(),
              let data = (line + "\n").data(using: .utf8) else { return }
        diagnosticsQueue.async { [weak self] in
            guard let self = self else { return }
            let maxBytes = 64 * 1024
            if self.backendDiagnosticsBytesWritten + data.count > maxBytes { return }
            do {
                try FileManager.default.createDirectory(at: file.deletingLastPathComponent(),
                    withIntermediateDirectories: true,
                    attributes: [.posixPermissions: 0o700])
                if !FileManager.default.fileExists(atPath: file.path) {
                    FileManager.default.createFile(atPath: file.path, contents: nil,
                        attributes: [.posixPermissions: 0o600])
                }
                try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
                let handle = try FileHandle(forWritingTo: file)
                defer { try? handle.close() }
                let size = handle.seekToEndOfFile()
                if size + UInt64(data.count) <= UInt64(maxBytes) {
                    handle.write(data)
                    self.backendDiagnosticsBytesWritten = Int(size) + data.count
                }
            } catch {}
        }
    }
    private func recordBackendExitDiagnostic(reason: String, status: Int32) {
        appendBackendDiagnosticLine("neuromap-server terminated unexpectedly (reason=\(reason), status=\(status))")
    }
    private func beginBackendDiagnostics(_ errors: Pipe) {
        // Bounded, owner-only diagnostics. Read stderr continuously even after
        // the log reaches its cap, so a chatty service never blocks on a full pipe.
        resetBackendDiagnosticsLog()
        DispatchQueue.global(qos: .utility).async { [weak self] in
            var buffer = Data()
            func recordLine(_ bytes: Data) {
                guard let line = String(data: bytes, encoding: .utf8) else { return }
                let lowered = line.lowercased()
                let secretHints = ["token", "password", "secret", "authorization",
                                   "bearer", "api-key", "apikey", "launch=",
                                   "cookie", "http://", "https://"]
                let clean = secretHints.contains(where: { lowered.contains($0) })
                    ? "[sensitive backend output omitted]"
                    : String(line.prefix(300))
                self?.appendBackendDiagnosticLine(clean)
            }
            while true {
                let chunk = errors.fileHandleForReading.readData(ofLength: 4096)
                if chunk.isEmpty { break }
                for byte in chunk {
                    if byte == 10 {
                        recordLine(buffer)
                        buffer.removeAll(keepingCapacity: true)
                    } else if buffer.count < 512 {
                        buffer.append(byte)
                    }
                }
            }
            // Go may exit without a terminal newline precisely when it
            // crashes; preserve the final bounded diagnostic fragment.
            if !buffer.isEmpty { recordLine(buffer) }
        }
    }
    // LaunchServices normally reuses an application, but users can still
    // start an identical .app from a second folder or direct executable.
    // Redirect Finder documents to the existing application before creating
    // another WebKit profile or backend process.
    private func forwardToRunningCopy() -> Bool {
        guard let bundleID = Bundle.main.bundleIdentifier else { return false }
        let pid = ProcessInfo.processInfo.processIdentifier
        guard let existing = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID)
            .first(where: { $0.processIdentifier != pid && !$0.isTerminated }) else { return false }
        let paths = pendingDocumentPaths
        if paths.isEmpty {
            existing.activate(options: [.activateIgnoringOtherApps])
            NSApp.terminate(nil)
            return true
        }
        guard let applicationURL = existing.bundleURL else {
            let alert = NSAlert()
            alert.alertStyle = .warning
            alert.messageText = GlaukaNativeLanguage.text("documentDeliveryFailed")
            alert.informativeText = GlaukaNativeLanguage.text("documentDeliveryHint")
            alert.runModal()
            NSApp.terminate(nil)
            return true
        }
        let configuration = NSWorkspace.OpenConfiguration()
        configuration.createsNewApplicationInstance = false
        configuration.activates = true
        NSWorkspace.shared.open(paths.map { URL(fileURLWithPath: $0) },
                                withApplicationAt: applicationURL,
                                configuration: configuration) { _, error in
            DispatchQueue.main.async {
                if let error = error {
                    NSAlert(error: error).runModal()
                }
                NSApp.terminate(nil)
            }
        }
        return true
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSWindow.allowsAutomaticWindowTabbing = false
        // File-open Apple events may arrive just AFTER didFinishLaunching.
        // A duplicate launcher with no pending files should briefly defer
        // forwarding so those events are not silently lost on termination.
        if pendingDocumentPaths.isEmpty, let id = Bundle.main.bundleIdentifier,
           NSRunningApplication.runningApplications(withBundleIdentifier: id)
               .contains(where: {
                   $0.processIdentifier != ProcessInfo.processInfo.processIdentifier && !$0.isTerminated
               }) {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                guard let self = self else { return }
                if self.forwardToRunningCopy() { return }
                self.launchBackendAndEditor()
            }
            return
        }
        if forwardToRunningCopy() { return }
        launchBackendAndEditor()
    }
    private func launchBackendAndEditor() {
        configureMenus()
        let appDir = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS")
        let server = appDir.appendingPathComponent("neuromap-server")
        let proc = Process()
        proc.executableURL = server
        proc.arguments = ["--mac-server"]
        var environment = ProcessInfo.processInfo.environment
        environment["GLAUKA_SYSTEM_LANGUAGE"] = GlaukaNativeLanguage.system
        environment["GLAUKA_MAC_NATIVE_HOST"] = "1"
        environment["GLAUKA_MAC_HOST_PID"] = String(ProcessInfo.processInfo.processIdentifier)
        proc.environment = environment
        let pipe = Pipe()
        let commands = Pipe()
        proc.standardOutput = pipe
        proc.standardInput = commands
        let backendErrors = Pipe()
        proc.standardError = backendErrors
        proc.terminationHandler = { [weak self] terminated in
            let reason = terminated.terminationReason == .uncaughtSignal ? "signal" : "exit"
            let status = terminated.terminationStatus
            DispatchQueue.main.async { [weak self] in
                guard let self = self, self.backend === terminated, self.startupComplete, !self.closeAllowed else { return }
                self.recordBackendExitDiagnostic(reason: reason, status: status)
            }
        }
        do { try proc.run() } catch { NSAlert(error: error).runModal(); NSApp.terminate(nil); return }
        // Start after successful launch; a failed Process.run must not leave
        // behind a blocked diagnostics reader on an unopened pipe.
        beginBackendDiagnostics(backendErrors)
        backend = proc
        backendInputPipe = commands
        backendInput = commands.fileHandleForWriting
        flushPendingDocuments()
        // The Go service must print its localhost address within a bounded time.
        let watchdog = DispatchWorkItem { [weak self] in
            guard let self = self, !self.startupComplete else { return }
            self.startupComplete = true
            if self.backend?.isRunning == true { self.backend?.terminate() }
            let alert = NSAlert()
            alert.messageText = GlaukaNativeLanguage.text("serviceError")
            alert.informativeText = GlaukaNativeLanguage.text("startupTimeout")
            alert.runModal()
            self.closeAllowed = true
            NSApp.terminate(nil)
        }
        startupTimeout = watchdog
        DispatchQueue.main.asyncAfter(deadline: .now() + 30, execute: watchdog)
        let handle = pipe.fileHandleForReading
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            var buf = Data()
            while buf.count < 4096 {
                let part = handle.readData(ofLength: 1)
                if part.isEmpty || part == Data([10]) { break }
                buf.append(part)
            }
            guard let urlText = String(data: buf, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines),
                  let url = URL(string: urlText), url.scheme == "http", url.host == "127.0.0.1", url.port != nil,
                  url.user == nil, url.password == nil else {
                DispatchQueue.main.async { [weak self] in
                    guard let self = self, !self.startupComplete else { return }
                    self.startupComplete = true
                    self.startupTimeout?.cancel()
                    // Two users can launch the same bundle within milliseconds.
                    // If the primary Cocoa app appeared after our initial
                    // check, forward its Finder events rather than failing.
                    if self.forwardToRunningCopy() { return }
                    NSAlert(error: NSError(domain:"Glauka",code:1,userInfo:[NSLocalizedDescriptionKey:GlaukaNativeLanguage.text("serviceError")])).runModal()
                    self.closeAllowed = true
                    NSApp.terminate(nil)
                }
                return
            }
            DispatchQueue.main.async { [weak self] in
                guard let self = self, !self.startupComplete else { return }
                self.startupComplete = true
                self.startupTimeout?.cancel()
                self.show(url: url)
            }
            // After the one-time startup URL, stdout carries only bounded
            // JSON acknowledgements; no UI work is performed on this thread.
            var line = Data()
            while true {
                let part = handle.readData(ofLength: 1)
                if part.isEmpty { break }
                if part == Data([10]) {
                    if let json = try? JSONSerialization.jsonObject(with: line) as? [String: Any],
                       let id = json["id"] as? String, id.count == 36,
                       let ok = json["ok"] as? Bool {
                        let reason = (json["reason"] as? String) ?? ""
                        DispatchQueue.main.async { [weak self] in
                            self?.receiveDocumentReply(id: id, ok: ok, reason: reason)
                        }
                    }
                    line.removeAll(keepingCapacity: true)
                } else if line.count < 4096 {
                    line.append(part)
                } else {
                    // A malformed line must never exhaust memory.
                    line.removeAll(keepingCapacity: true)
                }
            }
            DispatchQueue.main.async { [weak self] in
                guard let self = self, let id = self.activeDocumentID else { return }
                self.documentDeliveryFailed(id: id, reason: "channel")
            }
        }
    }
    private func configureMenus() {
        let main = NSMenu()
        let appItem = NSMenuItem()
        let appMenu = NSMenu(title: "Glauka")
        let quit = NSMenuItem(title: GlaukaNativeLanguage.text("quit"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        quit.target = NSApp
        appMenu.addItem(quit)
        main.addItem(appItem)
        appItem.submenu = appMenu

        let fileItem = NSMenuItem()
        let file = NSMenu(title: GlaukaNativeLanguage.text("fileMenu"))
        let newWindow = NSMenuItem(title: GlaukaNativeLanguage.text("newWindow"), action: #selector(newWindowFromMenu(_:)), keyEquivalent: "n")
        newWindow.target = self
        file.addItem(newWindow)
        let create = NSMenuItem(title: GlaukaNativeLanguage.text("newTab"), action: #selector(createMapFromMenu(_:)), keyEquivalent: "t")
        create.target = self
        file.addItem(create)
        let open = NSMenuItem(title: GlaukaNativeLanguage.text("openMap"), action: #selector(openMapFromMenu(_:)), keyEquivalent: "o")
        open.target = self
        file.addItem(open)
        file.addItem(.separator())
        let save = NSMenuItem(title: GlaukaNativeLanguage.text("saveMap"), action: #selector(saveMapFromMenu(_:)), keyEquivalent: "s")
        save.target = self
        file.addItem(save)
        let saveAll = NSMenuItem(title: GlaukaNativeLanguage.text("saveAll"), action: #selector(saveAllMapsFromMenu(_:)), keyEquivalent: "s")
        saveAll.keyEquivalentModifierMask = [.command, .shift]
        saveAll.target = self
        file.addItem(saveAll)
        file.addItem(.separator())
        let closeTab = NSMenuItem(title: GlaukaNativeLanguage.text("closeTab"), action: #selector(closeTabFromMenu(_:)), keyEquivalent: "w")
        closeTab.target = self
        file.addItem(closeTab)
        let closeAllTabs = NSMenuItem(title: GlaukaNativeLanguage.text("closeAllTabs"), action: #selector(closeAllTabsFromMenu(_:)), keyEquivalent: "")
        closeAllTabs.target = self
        file.addItem(closeAllTabs)
        let closeWin = NSMenuItem(title: GlaukaNativeLanguage.text("closeWindow"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        closeWin.keyEquivalentModifierMask = [.command, .shift]
        file.addItem(closeWin)
        main.addItem(fileItem)
        fileItem.submenu = file

        // Command shortcuts are owned here, not by the standard selectors.
        // AppKit would otherwise consume Cmd+C/V before the page can see them,
        // while an empty shortcut leaves WKWebView text fields unable to copy.
        let editItem = NSMenuItem()
        let edit = NSMenu(title: GlaukaNativeLanguage.text("editMenu"))
        addEditItem(edit, "undo", #selector(glaukaUndo(_:)), "z")
        addEditItem(edit, "redo", #selector(glaukaRedo(_:)), "z", shift: true)
        edit.addItem(.separator())
        addEditItem(edit, "cut", #selector(glaukaCut(_:)), "x")
        addEditItem(edit, "copy", #selector(glaukaCopy(_:)), "c")
        addEditItem(edit, "paste", #selector(glaukaPaste(_:)), "v")
        addEditItem(edit, "selectAll", #selector(glaukaSelectAll(_:)), "a")
        main.addItem(editItem)
        editItem.submenu = edit

        let viewItem = NSMenuItem()
        let view = NSMenu(title: GlaukaNativeLanguage.text("viewMenu"))
        addViewItem(view, "zoomIn", #selector(glaukaZoomIn(_:)), "+")
        addViewItem(view, "zoomOut", #selector(glaukaZoomOut(_:)), "-")
        addViewItem(view, "actualSize", #selector(glaukaZoomReset(_:)), "0")
        view.addItem(.separator())
        addViewItem(view, "fitToWindow", #selector(glaukaFitMap(_:)), "0", modifiers: [.command, .option])
        main.addItem(viewItem)
        viewItem.submenu = view

        let windowItem = NSMenuItem()
        let windows = NSMenu(title: GlaukaNativeLanguage.text("windowMenu"))
        windows.addItem(NSMenuItem(title: GlaukaNativeLanguage.text("minimize"), action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))
        main.addItem(windowItem)
        windowItem.submenu = windows
        NSApp.windowsMenu = windows
        NSApp.mainMenu = main
    }
    private func addEditItem(_ menu: NSMenu, _ title: String, _ action: Selector, _ key: String, shift: Bool = false) {
        let item = NSMenuItem(title: GlaukaNativeLanguage.text(title), action: action, keyEquivalent: key)
        item.target = self
        if shift { item.keyEquivalentModifierMask = [.command, .shift] }
        menu.addItem(item)
    }
    private func addViewItem(_ menu: NSMenu, _ title: String, _ action: Selector, _ key: String, modifiers: NSEvent.ModifierFlags = [.command]) {
        let item = NSMenuItem(title: GlaukaNativeLanguage.text(title), action: action, keyEquivalent: key)
        item.target = self
        item.keyEquivalentModifierMask = modifiers
        menu.addItem(item)
    }
    private func nativeTextFocused() -> Bool { activeWindowController()?.nativeTextFocused() ?? false }
    @objc private func glaukaUndo(_ sender: Any?) { routeEdit(editCommand(name: "undo", shift: false)) }
    @objc private func glaukaRedo(_ sender: Any?) { routeEdit(editCommand(name: "undo", shift: true)) }
    @objc private func glaukaCut(_ sender: Any?) { routeEdit(editCommand(name: "cut", shift: false)) }
    @objc private func glaukaCopy(_ sender: Any?) { routeEdit(editCommand(name: "copy", shift: false)) }
    @objc private func glaukaPaste(_ sender: Any?) { routeEdit(editCommand(name: "paste", shift: false)) }
    @objc private func glaukaSelectAll(_ sender: Any?) { routeEdit(editCommand(name: "selectAll", shift: false)) }
    @objc private func glaukaZoomIn(_ sender: Any?) { routeViewZoom("zoomIn") }
    @objc private func glaukaZoomOut(_ sender: Any?) { routeViewZoom("zoomOut") }
    @objc private func glaukaZoomReset(_ sender: Any?) { routeViewZoom("zoomReset") }
    @objc private func glaukaFitMap(_ sender: Any?) { routeViewZoom("fitMap") }
    private func routeViewZoom(_ name: String) {
        guard let controller = activeWindowController(), !controller.nativeTextFocused(), !controller.pageShortcutBlocked,
              trustedPage(controller.web.url) else { return }
        guard let data = try? JSONSerialization.data(withJSONObject: ["name": name]),
              let json = String(data: data, encoding: .utf8) else { return }
        controller.web.evaluateJavaScript("window.GlaukaMacEdit&&GlaukaMacEdit.command(" + json + ")", completionHandler: nil)
    }
    private func editCommand(name: String, shift: Bool) -> (name: String, shift: Bool, selector: Selector) {
        switch name {
        case "copy": return ("copy", false, #selector(NSText.copy(_:)))
        case "cut": return ("cut", false, #selector(NSText.cut(_:)))
        case "paste": return ("paste", false, #selector(NSText.paste(_:)))
        case "selectAll": return ("selectAll", false, #selector(NSResponder.selectAll(_:)))
        case "undo": return ("undo", shift, Selector((shift ? "redo:" : "undo:")))
        default: preconditionFailure("Comando di modifica sconosciuto")
        }
    }
    private func routeEdit(_ key: (name: String, shift: Bool, selector: Selector)) {
        guard let controller = activeWindowController() else { return }
        if controller.nativeTextFocused() || controller.pageEditingText {
            forwardEditing(key.selector, controller: controller)
            return
        }
        if controller.pageShortcutBlocked {
            // A modal can hold a mouse selection that is not a text field.
            // Copy and Select All must still reach WebKit; map edits must not.
            if key.name == "copy" || key.name == "selectAll" { forwardEditing(key.selector, controller: controller) }
            return
        }
        guard trustedPage(controller.web.url) else { return }
        var payload: [String: Any] = ["name": key.name, "shift": key.shift]
        if key.name == "paste" {
            if let image = pasteboardPNG() {
                payload["image"] = image
            } else {
                let board = NSPasteboard.general
                payload["text"] = String((board.string(forType: .string) ?? "").prefix(6_400_000))
                payload["html"] = String((board.string(forType: .html) ?? "").prefix(1_000_000))
            }
        }
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        let selector = key.selector
        controller.web.evaluateJavaScript("window.GlaukaMacEdit&&GlaukaMacEdit.command(" + json + ")") { [weak self, weak controller] result, _ in
            guard (result as? String) == "editing" else { return }
            DispatchQueue.main.async { [weak self, weak controller] in
                guard let controller = controller, !controller.isClosed else { return }
                self?.forwardEditing(selector, controller: controller)
            }
        }
    }
    private func forwardEditing(_ selector: Selector, controller: GlaukaWindowController) {
        if NSApp.sendAction(selector, to: nil, from: nil) { return }
        // Paste is not restored by execCommand in current WebKit. Only undo
        // and redo get that fallback when no Cocoa responder accepts them.
        let command: String
        switch selector {
        case Selector(("undo:")): command = "undo"
        case Selector(("redo:")): command = "redo"
        default: return
        }
        controller.web.evaluateJavaScript("document.execCommand('" + command + "')", completionHandler: nil)
    }
    private func pasteboardPNG() -> String? {
        let board = NSPasteboard.general
        let data: Data?
        if let png = board.data(forType: .png) {
            data = png
        } else if let tiff = board.data(forType: .tiff),
                  let image = NSBitmapImageRep(data: tiff),
                  let png = image.representation(using: .png, properties: [:]) {
            data = png
        } else {
            data = nil
        }
        guard let data, !data.isEmpty, data.count <= 12 * 1024 * 1024,
              data.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]) else { return nil }
        return data.base64EncodedString()
    }
    private func runEditorCommand(_ command: String) {
        activeWindowController()?.runEditorCommand(command)
    }
    @objc private func newWindowFromMenu(_ sender: Any?) {
        openNewWindow(relativeTo: activeWindowController())
    }
    @objc private func createMapFromMenu(_ sender: Any?) {
        runEditorCommand("document.getElementById('btn-new-tab')?.click()")
    }
    @objc private func saveMapFromMenu(_ sender: Any?) {
        runEditorCommand("Promise.resolve(window.neuroMapApp?.saveToFile?.()).catch(console.error)")
    }
    @objc private func saveAllMapsFromMenu(_ sender: Any?) {
        runEditorCommand("Promise.resolve(window.neuroMapApp?.saveAllTabs?.()).catch(console.error)")
    }
    @objc private func closeTabFromMenu(_ sender: Any?) {
        guard let controller = activeWindowController(), trustedPage(controller.web.url) else { return }
        let script = """
        (() => {
          const app = window.neuroMapApp;
          if (!app || !Array.isArray(app.tabs)) return 'window';
          const onlyCleanPlaceholder = Boolean(
            app._nmHomePlaceholder === true &&
            app.tabs.length === 1 &&
            !app.tabs[0]?.filePath &&
            !app.tabs[0]?.state?.isDirty
          );
          if (onlyCleanPlaceholder) return 'window';
          document.getElementById('menu-close-tab')?.click();
          return 'tab';
        })()
        """
        controller.web.evaluateJavaScript(script) { [weak controller] result, _ in
            guard (result as? String) == "window" else { return }
            DispatchQueue.main.async { [weak controller] in
                guard let controller = controller, !controller.isClosed else { return }
                controller.window.performClose(nil)
            }
        }
    }
    @objc private func closeAllTabsFromMenu(_ sender: Any?) {
        runEditorCommand("document.getElementById('menu-close-all-tabs')?.click()")
    }
    @objc private func openMapFromMenu(_ sender: Any?) {
        let chooser = NSOpenPanel()
        chooser.canChooseDirectories = false
        chooser.canChooseFiles = true
        chooser.allowsMultipleSelection = true
        chooser.allowedContentTypes = supportedDocuments.sorted().compactMap { UTType(filenameExtension: $0) }
        chooser.begin { [weak self] result in
            guard result == .OK else { return }
            self?.enqueueDocuments(chooser.urls.map { $0.path })
        }
    }

    private func buildWindowURL(baseURL: URL, slot: String, blank: Bool) -> URL {
        if slot == "primary" && !blank { return baseURL }
        guard var components = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else { return baseURL }
        var items = (components.queryItems ?? []).filter { $0.name != "slot" && $0.name != "blank" }
        items.append(URLQueryItem(name: "slot", value: slot))
        if blank { items.append(URLQueryItem(name: "blank", value: "1")) }
        components.queryItems = items
        return components.url ?? baseURL
    }

    func show(url: URL, slot: String = "primary", isPrimary: Bool = true, blank: Bool = false, cascadeFrom source: GlaukaWindowController? = nil) {
        if trustedOrigin == nil { trustedOrigin = url }
        let targetURL = buildWindowURL(baseURL: url, slot: slot, blank: blank)
        let controller = GlaukaWindowController(
            delegate: self,
            url: targetURL,
            slot: slot,
            isPrimary: isPrimary,
            cascadeFrom: source?.window
        )
        windowControllers.append(controller)
        NSApp.activate(ignoringOtherApps: true)
    }

    func openNewWindow(relativeTo source: GlaukaWindowController? = nil) {
        guard let baseURL = trustedOrigin else { return }
        let suffix = String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16))
        let slot = "win_" + suffix
        let anchor = source ?? activeWindowController()
        show(url: baseURL, slot: slot, isPrimary: false, blank: true, cascadeFrom: anchor)
    }

    func windowDidClose(_ controller: GlaukaWindowController) {
        windowControllers.removeAll { $0 === controller }
        // Keep the controller alive past AppKit's synchronous windowWillClose unwind.
        DispatchQueue.main.async {
            _ = controller
        }
        if !pendingQuit && windowControllers.isEmpty {
            closeAllowed = true
            NSApp.terminate(nil)
        }
    }

    private func cancelPendingQuit() {
        pendingQuit = false
        quitQueue.removeAll()
        for controller in windowControllers {
            controller.closeAllowed = false
        }
        NSApp.reply(toApplicationShouldTerminate: false)
    }

    private func processNextQuitController() {
        while !quitQueue.isEmpty {
            let controller = quitQueue.removeFirst()
            guard windowControllers.contains(where: { $0 === controller }) else { continue }
            controller.window.makeKeyAndOrderFront(nil)
            controller.beginClose { [weak self] allowed in
                guard let self = self, self.pendingQuit else { return }
                if !allowed {
                    self.cancelPendingQuit()
                    return
                }
                self.processNextQuitController()
            }
            return
        }
        pendingQuit = false
        closeAllowed = true
        for controller in windowControllers {
            controller.closeAllowed = true
        }
        NSApp.reply(toApplicationShouldTerminate: true)
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if closeAllowed || windowControllers.isEmpty { return .terminateNow }
        if pendingQuit {
            if let busy = windowControllers.first(where: { $0.closeInProgress }) {
                busy.offerUnresponsiveClose(attempt: busy.closeAttempt)
            }
            return .terminateLater
        }
        pendingQuit = true
        quitQueue = windowControllers
        processNextQuitController()
        return .terminateLater
    }

    func applicationWillTerminate(_ notification: Notification) {
        try? backendInput?.close()
        backendInput = nil
        backendInputPipe = nil
        if backend?.isRunning == true { backend?.terminate() }
    }
}
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()

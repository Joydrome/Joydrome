import SwiftUI
import WebKit
import AVFoundation
import UniformTypeIdentifiers

// Joydrome for iPhone and iPad. The games are inside the app and need no internet, except to play with others.
// © 2026 Alier Vega-Morales. All rights reserved.
@main struct JoydromeApp: App {
    init() { try? AVAudioSession.sharedInstance().setCategory(.playback, options: [.mixWithOthers]) }
    var body: some Scene { WindowGroup { Screen().ignoresSafeArea().persistentSystemOverlays(.hidden).statusBarHidden().defersSystemGestures(on: .all) } }
}

struct Screen: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Player { Player() }
    func updateUIViewController(_ c: Player, context: Context) {}
}

// Hands the page the files that came with the app.
final class Files: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.url(forResource: "www", withExtension: nil)!.standardizedFileURL
    func webView(_ w: WKWebView, start t: any WKURLSchemeTask) {
        guard let u = t.request.url else { return }
        let f = root.appendingPathComponent(u.path == "/" ? "index.html" : u.path).standardizedFileURL
        guard f.path.hasPrefix(root.path + "/"), let d = try? Data(contentsOf: f, options: .mappedIfSafe) else {
            t.didReceive(HTTPURLResponse(url: u, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!); t.didFinish(); return
        }
        let own = ["js": "text/javascript", "wasm": "application/wasm", "woff2": "font/woff2", "json": "application/json", "html": "text/html; charset=utf-8", "css": "text/css; charset=utf-8", "txt": "text/plain; charset=utf-8", "webp": "image/webp"]
        let kind = own[f.pathExtension.lowercased()] ?? UTType(filenameExtension: f.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        t.didReceive(HTTPURLResponse(url: u, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": kind, "Content-Length": String(d.count), "Cache-Control": "no-cache"])!)
        t.didReceive(d); t.didFinish()
    }
    func webView(_ w: WKWebView, stop t: any WKURLSchemeTask) {}
}

// Keeps the progress of the games in the app's own folder, which iCloud and Finder backups include.
final class Box: NSObject, WKScriptMessageHandlerWithReply {
    private let dir: URL = { let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Saves"); try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); return d }()
    private func file(_ k: String) -> URL { dir.appendingPathComponent(String(k.filter { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }.prefix(80)) + ".txt") }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler done: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard let q = m.body as? [String: Any] else { return done(nil, "What?") }
        if let k = q["get"] as? String { return done((try? String(contentsOf: file(k), encoding: .utf8)) ?? NSNull(), nil) }
        if let k = q["set"] as? String, let v = q["to"] as? String { do { try v.write(to: file(k), atomically: true, encoding: .utf8); return done(true, nil) } catch { return done(nil, error.localizedDescription) } }
        done(nil, "What?")
    }
}

final class Player: UIViewController, WKNavigationDelegate, WKUIDelegate {
    static let home = URL(string: "joydrome://app/index.html")!
    private var web: WKWebView!

    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape } // games are always wide; where iPadOS does not listen, web/turn.js lays the page on its side
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 14 / 255, green: 15 / 255, blue: 19 / 255, alpha: 1)
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Files(), forURLScheme: "joydrome")
        c.userContentController.addScriptMessageHandler(Box(), contentWorld: .page, name: "box")
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        web = WKWebView(frame: view.bounds, configuration: c)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false; web.backgroundColor = view.backgroundColor
        web.scrollView.isScrollEnabled = false; web.scrollView.bounces = false; web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false; web.navigationDelegate = self; web.uiDelegate = self
        view.addSubview(web)
        UIApplication.shared.isIdleTimerDisabled = true
        web.load(URLRequest(url: Player.home))
        #if DEBUG
        web.isInspectable = true; probe()
        #endif
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { web.load(URLRequest(url: Player.home)) }
    // Links to the web open in the browser, never in here.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url, let s = u.scheme, s.hasPrefix("http") else { return done(.allow) }
        UIApplication.shared.open(u); done(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { if let u = a.request.url { UIApplication.shared.open(u) }; return nil }

    #if DEBUG
    // Only in test builds: says how the page is doing, and starts a game when asked to.
    private func probe() {
        let play = ProcessInfo.processInfo.environment["PLAY"]
        Timer.scheduledTimer(withTimeInterval: 6, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.web.evaluateJavaScript("JSON.stringify({secure:self.isSecureContext,box:!!box,games:GAMES.length,rtc:typeof RTCPeerConnection,pads:typeof navigator.getGamepads,share:!!navigator.share,edges:edges(),now:joydrome.now&&joydrome.now.g.slug,ready:!!(joydrome.now&&joydrome.now.game),frames:joydrome.now&&joydrome.now.game&&joydrome.now.game.tile?joydrome.now.game.tile.frames:0,note:document.querySelector('#toast').textContent,w:innerWidth,h:innerHeight})") { r, e in NSLog("JOYPROBE %@", (r as? String) ?? String(describing: e)) }
                if let play, !play.isEmpty { self?.web.evaluateJavaScript("window.joydrome&&GAMES.length&&!window.went?(window.went=1,joydrome.play(GAMES.find(g=>g.slug==='\(play)')),1):0", completionHandler: nil) }
            }
        }
    }
    #endif
}

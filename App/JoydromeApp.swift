import SwiftUI
import WebKit
import AVFoundation

// Joydrome for iPhone and iPad: the same Joydrome as everywhere else, on the whole screen.
@main struct JoydromeApp: App {
    init() { try? AVAudioSession.sharedInstance().setCategory(.playback, options: [.mixWithOthers]) }
    var body: some Scene { WindowGroup { Screen().ignoresSafeArea().persistentSystemOverlays(.hidden).statusBarHidden().defersSystemGestures(on: .all) } }
}

struct Screen: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Player { Player() }
    func updateUIViewController(_ c: Player, context: Context) {}
}

final class Player: UIViewController, WKNavigationDelegate, WKUIDelegate {
    static let home = URL(string: "https://joydrome.github.io/Joydrome/")!
    private var web: WKWebView!
    private let note = UIStackView(), text = UILabel()

    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 16 / 255, green: 16 / 255, blue: 22 / 255, alpha: 1)
        let c = WKWebViewConfiguration()
        c.limitsNavigationsToAppBoundDomains = true // lets the page keep itself on the device
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.userContentController.addUserScript(WKUserScript(source: "Object.defineProperty(navigator,'standalone',{value:true})", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: view.bounds, configuration: c)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false; web.backgroundColor = view.backgroundColor
        web.scrollView.isScrollEnabled = false; web.scrollView.bounces = false; web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false; web.navigationDelegate = self; web.uiDelegate = self
        view.addSubview(web)
        text.text = "Joydrome needs the internet the first time you open it."; text.textColor = .white; text.numberOfLines = 0; text.textAlignment = .center
        let again = UIButton(type: .system, primaryAction: UIAction(title: "Try again") { [weak self] _ in self?.open() })
        note.axis = .vertical; note.spacing = 16; note.addArrangedSubview(text); note.addArrangedSubview(again); note.isHidden = true; note.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(note)
        NSLayoutConstraint.activate([note.centerXAnchor.constraint(equalTo: view.centerXAnchor), note.centerYAnchor.constraint(equalTo: view.centerYAnchor), note.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, multiplier: 0.8)])
        UIApplication.shared.isIdleTimerDisabled = true
        open()
        #if DEBUG
        probe()
        #endif
    }
    private func open() { note.isHidden = true; web.load(URLRequest(url: Player.home)) }

    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { if (e as NSError).code != NSURLErrorCancelled { note.isHidden = false } }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { open() }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url, a.targetFrame?.isMainFrame ?? true, let s = u.scheme, s.hasPrefix("http"), u.host != Player.home.host else { return done(.allow) }
        UIApplication.shared.open(u); done(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { if let u = a.request.url { UIApplication.shared.open(u) }; return nil }
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler done: @escaping (WKPermissionDecision) -> Void) { done(o.host == Player.home.host ? .grant : .deny) }

    #if DEBUG
    // Only in test builds: says how the page is doing, and starts a game when asked to.
    private func probe() {
        let play = ProcessInfo.processInfo.environment["PLAY"]
        Timer.scheduledTimer(withTimeInterval: 8, repeats: true) { [weak self] _ in
            self?.web.evaluateJavaScript("JSON.stringify({boot:(document.querySelector('#bootNote')||{}).textContent||'',isolated:self.crossOriginIsolated,sw:!!(navigator.serviceWorker&&navigator.serviceWorker.controller),games:typeof S==='undefined'?-1:S.games.length,version:typeof S==='undefined'?'':S.version,mode:typeof mode==='undefined'?'':mode,kind:window.JOY&&JOY.kind,installed:!!(window.JOY&&JOY.installed&&JOY.installed()),w:innerWidth,h:innerHeight,frames:typeof PD!=='undefined'&&PD?PD.frame():0})") { r, e in NSLog("JOYPROBE %@", (r as? String) ?? String(describing: e)) }
            if let play { self?.web.evaluateJavaScript("typeof S!=='undefined'&&S.games.length&&mode==='browse'&&!window.went?(window.went=1,layers.slice().reverse().forEach(l=>l.close(true)),play(S.games.find(g=>g.system==='\(play)')),1):0", completionHandler: nil) }
        }
    }
    #endif
}

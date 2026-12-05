// Weg da Studio – iPhone/iPad-App
// - Seite läuft unter wegda://app/ (feste Herkunft: Tisch, Sessions und Tribe-Daten bleiben bei Updates erhalten)
// - CoreMIDI-Brücke (WDS_ANDROID-Schnittstelle): USB-/Bluetooth-Controller, LEDs, SysEx
// - WDS_HOST: Update ohne Neuinstallation, Aufnahmen in der Dateien-App, Bildschirm anlassen

import UIKit
import WebKit
import CoreMIDI
import AVFoundation

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        try? s.setActive(true)
        let w = UIWindow(frame: UIScreen.main.bounds)
        w.rootViewController = WebVC()
        w.makeKeyAndVisible()
        window = w
        return true
    }
}

extension String {
    /// als JavaScript-Zeichenkette (mit Anführungszeichen)
    var jsQuoted: String {
        guard let d = try? JSONSerialization.data(withJSONObject: [self]), let s = String(data: d, encoding: .utf8) else { return "\"\"" }
        return String(s.dropFirst().dropLast())
    }
}

// MARK: - Seite ausliefern (eingebaut oder per Update)
final class Pages: NSObject, WKURLSchemeHandler {
    static let title = "<title>Weg da Studio 3</title>"
    static var docs: URL { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0] }
    static var updFile: URL { docs.appendingPathComponent(".app/index.html") }
    static var bundled: URL { Bundle.main.url(forResource: "index", withExtension: "html")! }

    static func version(of data: Data) -> String {
        let s = String(decoding: data.prefix(4000), as: UTF8.self)
        guard let r = s.range(of: "name=\"wds-version\" content=\"") , let e = s[r.upperBound...].firstIndex(of: "\"") else { return "0" }
        return String(s[r.upperBound..<e])
    }
    static func newer(_ a: String, _ b: String) -> Bool { a.compare(b, options: .numeric) == .orderedDescending }
    static func active() -> Data {
        let b = (try? Data(contentsOf: bundled)) ?? Data()
        if let u = try? Data(contentsOf: updFile) {
            if newer(version(of: u), version(of: b)) && String(decoding: u.prefix(4000), as: UTF8.self).contains(title) { return u }
            try? FileManager.default.removeItem(at: updFile)
        }
        return b
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let p = url.path
        if p.isEmpty || p == "/" || p == "/index.html" {
            let d = Pages.active()
            let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                    headerFields: ["Content-Type": "text/html; charset=utf-8", "Content-Length": "\(d.count)", "Cache-Control": "no-store"])!
            task.didReceive(r); task.didReceive(d); task.didFinish()
        } else {
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/plain"])!
            task.didReceive(r); task.didReceive(Data()); task.didFinish()
        }
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

// MARK: - Oberfläche
final class WebVC: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    var web: WKWebView!
    let midi = MidiBridge()
    let pages = Pages()

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    override func loadView() {
        midi.start()
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.setURLSchemeHandler(pages, forURLScheme: "wegda")
        let uc = WKUserContentController()
        uc.add(self, name: "midi")
        uc.add(self, name: "host")
        uc.addUserScript(WKUserScript(source: shim(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController = uc
        web = WKWebView(frame: .zero, configuration: cfg)
        web.isOpaque = true
        web.backgroundColor = UIColor(red: 0.04, green: 0.06, blue: 0.08, alpha: 1)
        web.scrollView.backgroundColor = web.backgroundColor
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = self
        web.uiDelegate = self
        if #available(iOS 16.4, *) { web.isInspectable = true }
        view = web
        midi.onList = { [weak self] json in self?.js("window.__wdsIosMidiList&&__wdsIosMidiList(\(json.jsQuoted))") }
        midi.onIn = { [weak self] id, bytes in
            self?.js("window.__wdsAndIn&&__wdsAndIn(\(id.jsQuoted),[\(bytes.map { String($0) }.joined(separator: ","))])")
        }
        web.load(URLRequest(url: URL(string: "wegda://app/index.html")!))
    }

    func shim() -> String {
        return """
        (()=>{const H=window.webkit.messageHandlers;let L=\(midi.listJSON().jsQuoted);
        window.__wdsIosMidiList=j=>{L=j;if(window.__wdsAndState)window.__wdsAndState();};
        window.WDS_ANDROID={ios:true,midiList:()=>L,midiOpen:id=>{H.midi.postMessage({op:'open',id:String(id)});return true;},midiSend:(id,csv)=>{H.midi.postMessage({op:'send',id:String(id),d:String(csv)});}};
        window.WDS_HOST={ios:true,desktop:false,info:()=>JSON.stringify({shell:'ios',shellVer:'\(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")'}),
          keepScreenOn:on=>H.host.postMessage({op:'keep',on:!!on}),
          installUpdate:h=>{H.host.postMessage({op:'update',html:String(h||'')});return '';},
          saveFile:(n,m,b)=>{H.host.postMessage({op:'save',n:String(n||'Aufnahme'),b:String(b||'')});return 'Gespeichert in der Dateien-App: Weg da › Aufnahmen';}};
        })();
        """
    }

    func js(_ s: String) { DispatchQueue.main.async { [weak self] in self?.web?.evaluateJavaScript(s, completionHandler: nil) } }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let op = b["op"] as? String else { return }
        if m.name == "midi" {
            let id = b["id"] as? String ?? ""
            if op == "open" { midi.open(id) }
            if op == "send", let d = b["d"] as? String {
                midi.send(id, d.split(separator: ",").compactMap { UInt8($0.trimmingCharacters(in: .whitespaces)) })
            }
            return
        }
        switch op {
        case "keep":
            UIApplication.shared.isIdleTimerDisabled = (b["on"] as? Bool) ?? false
        case "update":
            guard let h = b["html"] as? String, h.prefix(4000).contains(Pages.title) else { return }
            let d = Data(h.utf8)
            guard Pages.version(of: d) != "0" else { return }
            try? FileManager.default.createDirectory(at: Pages.updFile.deletingLastPathComponent(), withIntermediateDirectories: true)
            try? d.write(to: Pages.updFile, options: .atomic)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in self?.web.reloadFromOrigin() }
        case "save":
            let name = ((b["n"] as? String) ?? "Aufnahme").replacingOccurrences(of: "/", with: "_")
            guard let data = Data(base64Encoded: (b["b"] as? String) ?? "", options: .ignoreUnknownCharacters) else { return }
            let dir = Pages.docs.appendingPathComponent("Aufnahmen")
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            var f = dir.appendingPathComponent(name)
            var n = 2
            while FileManager.default.fileExists(atPath: f.path) {
                let ext = (name as NSString).pathExtension, base = (name as NSString).deletingPathExtension
                f = dir.appendingPathComponent("\(base) (\(n))" + (ext.isEmpty ? "" : ".\(ext)")); n += 1
            }
            try? data.write(to: f, options: .atomic)
        default: break
        }
    }

    // Links nach außen in Safari öffnen
    func webView(_ webView: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = a.request.url, let s = u.scheme, s == "http" || s == "https", a.targetFrame?.isMainFrame ?? true, a.navigationType == .linkActivated || a.targetFrame == nil {
            UIApplication.shared.open(u); decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures w: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, u.scheme == "http" || u.scheme == "https" { UIApplication.shared.open(u) }
        return nil
    }
    // Mikrofon für Funk erlauben (iOS 15+)
    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(.grant)
    }
}

// MARK: - CoreMIDI
final class MidiBridge {
    var client = MIDIClientRef()
    var inPort = MIDIPortRef()
    var outPort = MIDIPortRef()
    var onList: ((String) -> Void)?
    var onIn: ((String, [UInt8]) -> Void)?
    var connected = Set<MIDIUniqueID>()

    func start() {
        MIDIClientCreateWithBlock("WegDa" as CFString, &client) { [weak self] n in
            if n.pointee.messageID == .msgSetupChanged || n.pointee.messageID == .msgObjectAdded || n.pointee.messageID == .msgObjectRemoved {
                DispatchQueue.main.async { self?.publish() }
            }
        }
        MIDIInputPortCreateWithBlock(client, "in" as CFString, &inPort) { [weak self] list, ref in
            guard let self = self, let ref = ref else { return }
            let uid = MIDIUniqueID(bitPattern: UInt32(truncatingIfNeeded: Int(bitPattern: ref) - 1))
            let id = "s\(uid)"
            let count = Int(list.pointee.numPackets)
            var p = UnsafeMutableRawPointer(mutating: UnsafeRawPointer(list)).advanced(by: 4)
            for _ in 0..<count {
                let lo = p.load(fromByteOffset: 8, as: UInt8.self), hi = p.load(fromByteOffset: 9, as: UInt8.self)
                let len = Int(lo) | (Int(hi) << 8)
                let bytes = (0..<len).map { p.load(fromByteOffset: 10 + $0, as: UInt8.self) }
                for msg in MidiBridge.split(bytes) { self.onIn?(id, msg) }
                p = p.advanced(by: (10 + len + 3) & ~3)
            }
        }
        MIDIOutputPortCreate(client, "out" as CFString, &outPort)
    }

    /// teilt einen Paket-Inhalt in einzelne MIDI-Nachrichten
    static func split(_ b: [UInt8]) -> [[UInt8]] {
        var out: [[UInt8]] = [], i = 0
        while i < b.count {
            let s = b[i]
            if s < 0x80 { i += 1; continue }
            if s >= 0xF8 { out.append([s]); i += 1; continue }
            if s == 0xF0 { var j = i + 1; while j < b.count && b[j] != 0xF7 { j += 1 }; out.append(Array(b[i...min(j, b.count - 1)])); i = j + 1; continue }
            let h = s & 0xF0
            let n = (h == 0xC0 || h == 0xD0 || s == 0xF1 || s == 0xF3) ? 2 : (s >= 0xF4 ? 1 : 3)
            if i + n <= b.count { out.append(Array(b[i..<i + n])) }
            i += n
        }
        return out
    }

    func str(_ o: MIDIObjectRef, _ k: CFString) -> String? {
        var s: Unmanaged<CFString>?
        if MIDIObjectGetStringProperty(o, k, &s) == noErr, let v = s?.takeRetainedValue() { return v as String }
        return nil
    }
    func uid(_ o: MIDIObjectRef) -> MIDIUniqueID { var u: MIDIUniqueID = 0; MIDIObjectGetIntegerProperty(o, kMIDIPropertyUniqueID, &u); return u }
    func devName(_ e: MIDIEndpointRef) -> String {
        var ent = MIDIEntityRef(), dev = MIDIDeviceRef()
        if MIDIEndpointGetEntity(e, &ent) == noErr, MIDIEntityGetDevice(ent, &dev) == noErr, let n = str(dev, kMIDIPropertyName) { return n }
        return str(e, kMIDIPropertyDisplayName) ?? "MIDI"
    }

    func listJSON() -> String {
        var arr: [[String: String]] = []
        var now = Set<MIDIUniqueID>()
        for i in 0..<MIDIGetNumberOfSources() {
            let e = MIDIGetSource(i); let u = uid(e); now.insert(u)
            arr.append(["id": "s\(u)", "name": str(e, kMIDIPropertyDisplayName) ?? "MIDI", "devName": devName(e), "manufacturer": str(e, kMIDIPropertyManufacturer) ?? "", "type": "input"])
        }
        for i in 0..<MIDIGetNumberOfDestinations() {
            let e = MIDIGetDestination(i)
            arr.append(["id": "d\(uid(e))", "name": str(e, kMIDIPropertyDisplayName) ?? "MIDI", "devName": devName(e), "manufacturer": str(e, kMIDIPropertyManufacturer) ?? "", "type": "output"])
        }
        connected = connected.intersection(now)
        guard let d = try? JSONSerialization.data(withJSONObject: arr), let s = String(data: d, encoding: .utf8) else { return "[]" }
        return s
    }
    func publish() { onList?(listJSON()) }

    func open(_ id: String) {
        guard id.hasPrefix("s"), let u = Int32(id.dropFirst()), !connected.contains(u) else { return }
        for i in 0..<MIDIGetNumberOfSources() {
            let e = MIDIGetSource(i)
            if uid(e) == u {
                let ref = UnsafeMutableRawPointer(bitPattern: Int(UInt32(bitPattern: u)) + 1)
                if MIDIPortConnectSource(inPort, e, ref) == noErr { connected.insert(u) }
            }
        }
    }

    func send(_ id: String, _ bytes: [UInt8]) {
        guard id.hasPrefix("d"), let u = Int32(id.dropFirst()), !bytes.isEmpty else { return }
        var dest: MIDIEndpointRef = 0
        for i in 0..<MIDIGetNumberOfDestinations() { let e = MIDIGetDestination(i); if uid(e) == u { dest = e; break } }
        if dest == 0 { return }
        let size = 256 + bytes.count
        let raw = UnsafeMutableRawPointer.allocate(byteCount: size, alignment: 8)
        defer { raw.deallocate() }
        let pl = raw.bindMemory(to: MIDIPacketList.self, capacity: 1)
        var pkt = MIDIPacketListInit(pl)
        pkt = MIDIPacketListAdd(pl, size, pkt, 0, bytes.count, bytes)
        MIDISend(outPort, dest, pl)
    }
}

import AppKit
import Foundation

/// Raksha Buddy — minimal macOS menu bar client for the local daemon.
/// Polls GET /status every 3s; Approve/Dismiss POST /feedback.
/// Build: ./build.sh   (no Xcode required)

let daemon = ProcessInfo.processInfo.environment["RAKSHA_DAEMON_URL"] ?? "http://127.0.0.1:8787"

final class AppDelegate: NSObject, NSApplicationDelegate {
    var item: NSStatusItem!
    var lastId: Int?
    var timer: Timer?

    func applicationDidFinishLaunching(_ notice: Notification) {
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.title = "R"
        item.button?.toolTip = "Raksha Buddy"
        timer = Timer.scheduledTimer(withTimeInterval: 3.0, repeats: true) { _ in self.refresh() }
        refresh()
    }

    func get(_ path: String, _ completion: @escaping (Data?) -> Void) {
        var req = URLRequest(url: URL(string: daemon + path)!)
        req.timeoutInterval = 2
        URLSession.shared.dataTask(with: req) { data, _, _ in completion(data) }.resume()
    }

    func post(_ path: String, _ body: [String: Any]) {
        var req = URLRequest(url: URL(string: daemon + path)!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession.shared.dataTask(with: req).resume()
    }

    func refresh() {
        get("/status") { data in
            DispatchQueue.main.async {
                guard let data = data,
                      let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
                else {
                    print("daemon offline")
                    self.item.button?.title = "R?"
                    self.item.menu = self.buildMenu(status: "daemon offline", reply: nil, id: nil, metrics: nil,
                                                    pending: 0, lastSuggestion: nil)
                    return
                }
                let last = json["last_interaction"] as? [String: Any]
                let id = last?["id"] as? Int
                self.lastId = id
                let reply = String((last?["reply"] as? String ?? "").prefix(100))
                let metrics = json["metrics"] as? [String: Any]
                let pending = json["pending_suggestions"] as? Int ?? 0
                let lastSuggestion = json["last_suggestion"] as? [String: Any]
                let status = "provider: \(json["provider"] as? String ?? "?")"
                print("status: \(status) last#\(id.map(String.init) ?? "-") pending\(pending)")
                self.item.button?.title = pending > 0 ? "R⚡" : "R"
                self.item.menu = self.buildMenu(status: status, reply: reply, id: id, metrics: metrics,
                                                pending: pending, lastSuggestion: lastSuggestion)
            }
        }
    }

    func buildMenu(status: String, reply: String?, id: Int?, metrics: [String: Any]?,
                   pending: Int, lastSuggestion: [String: Any]?) -> NSMenu {
        let menu = NSMenu()
        menu.addItem(withTitle: "Raksha Buddy — \(status)", action: nil, keyEquivalent: "")
        if pending > 0 {
            menu.addItem(NSMenuItem.separator())
            if let s = lastSuggestion {
                menu.addItem(withTitle: "⚡ \(pending) pending: \(s["file"] as? String ?? "file")", action: nil, keyEquivalent: "")
                menu.addItem(withTitle: String((s["proposal"] as? String ?? "").prefix(90)) + "…", action: nil, keyEquivalent: "")
            }
            menu.addItem(withTitle: "Decide: node src/cli.ts suggestions", action: nil, keyEquivalent: "")
        }
        if let reply = reply, !reply.isEmpty {
            menu.addItem(NSMenuItem.separator())
            menu.addItem(withTitle: "Last: \(reply)…", action: nil, keyEquivalent: "")
        }
        if let id = id {
            let accept = NSMenuItem(title: "Approve #\(id)", action: #selector(approve), keyEquivalent: "")
            accept.target = self
            menu.addItem(accept)
            let dismiss = NSMenuItem(title: "Dismiss #\(id)", action: #selector(dismiss), keyEquivalent: "")
            dismiss.target = self
            menu.addItem(dismiss)
        }
        if let m = metrics, let rate = m["acceptance_rate"] as? Double {
            menu.addItem(NSMenuItem.separator())
            menu.addItem(withTitle: String(format: "Acceptance rate: %.0f%%  (%d chats, %d corrections)",
                rate * 100, m["chats"] as? Int ?? 0, m["corrections"] as? Int ?? 0),
                action: nil, keyEquivalent: "")
        }
        menu.addItem(NSMenuItem.separator())
        let quit = NSMenuItem(title: "Quit", action: #selector(quit), keyEquivalent: "q")
        quit.target = self
        menu.addItem(quit)
        return menu
    }

    @objc func approve() { if let id = lastId { post("/feedback", ["id": id, "accepted": true]) } }
    @objc func dismiss() { if let id = lastId { post("/feedback", ["id": id, "accepted": false]) } }
    @objc func quit() { NSApp.terminate(nil) }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()

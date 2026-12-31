// Raksha Buddy — Tauri shell.
// The app is a thin client: all intelligence, memory, and preferences live in
// the local daemon (src/daemon.ts, 127.0.0.1:8787). The webview frontend in
// ../frontend talks to it over HTTP. Keep it that way — one brain, many bodies.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Raksha Buddy");
}

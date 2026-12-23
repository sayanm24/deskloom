fn main() {
    // Rebuild whenever the interface changes, so the app never ships an old one.
    println!("cargo:rerun-if-changed=../dist");
    println!("cargo:rerun-if-changed=app.manifest");
    let win = tauri_build::WindowsAttributes::new().app_manifest(include_str!("app.manifest"));
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(win)).expect("tauri build");
}

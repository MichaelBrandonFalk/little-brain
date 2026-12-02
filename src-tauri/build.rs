fn main() {
    println!("cargo:rerun-if-changed=native/microphone.cpp");
    cc::Build::new().cpp(true).std("c++17").file("native/microphone.cpp").compile("microphone_status");
    match std::env::var("CARGO_CFG_TARGET_OS").unwrap().as_str() {
        "macos" => println!("cargo:rustc-link-lib=framework=CoreAudio"),
        "windows" => println!("cargo:rustc-link-lib=ole32"),
        "linux" => println!("cargo:rustc-link-lib=pulse"),
        _ => {}
    }
    tauri_build::build();
}

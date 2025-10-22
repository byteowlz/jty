fn main() {
    use json2yaml2toml::*;
    
    let json_input = r#"{"name":"John Doe","age":32,"email":"john@example.com"}"#;
    
    println!("=== JSON Input ===");
    println!("{}\n", json_input);
    
    println!("Note: WASM functions can't be called from regular Rust CLI");
    println!("The conversion logic is only exposed via WASM bindings");
    println!("Run 'cargo test' to verify the conversion logic works");
}

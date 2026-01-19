![banner](banner.png)

# jty

A universal data viewer and editor for JSON, YAML, and TOML formats.

## Features

- View and edit structured data in JSON, YAML, and TOML formats
- Live synchronization between raw text and visual preview
- Syntax highlighting with dark/light themes
- Interactive form-based editing with collapsible sections
- Add, delete, and rename fields and sections
- Export data in any supported format

## Development

### Web

```bash
bun install
bun dev
```

### Desktop (Tauri)

```bash
bun install
bun tauri dev
```

## Build

### Web

```bash
bun run build
```

### Desktop (Tauri)

```bash
bun tauri build
```

This produces native binaries for your platform in `src-tauri/target/release/bundle/`.

## Project Structure

- `src/` - React frontend
- `src-tauri/` - Tauri backend (Rust)
- `json2yaml2toml/` - WASM converter library (Rust)

use serde_json::Value;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn convert(input: &str, from: &str, to: &str) -> Result<String, JsValue> {
    convert_impl(input, from, to).map_err(|err| JsValue::from_str(&err))
}

#[derive(Debug, Copy, Clone, PartialEq, Eq)]
enum Format {
    Json,
    Yaml,
    Toml,
}

impl Format {
    fn parse(label: &str) -> Result<Self, String> {
        match label.trim().to_ascii_lowercase().as_str() {
            "json" => Ok(Format::Json),
            "yaml" | "yml" => Ok(Format::Yaml),
            "toml" => Ok(Format::Toml),
            other => Err(format!("Unsupported format: {}", other)),
        }
    }
}

fn convert_impl(input: &str, from: &str, to: &str) -> Result<String, String> {
    let from_format = Format::parse(from)?;
    let to_format = Format::parse(to)?;

    if from_format == to_format {
        return Ok(input.to_string());
    }

    let value = parse_to_value(input, from_format)?;
    serialize_value(&value, to_format)
}

fn parse_to_value(input: &str, format: Format) -> Result<Value, String> {
    match format {
        Format::Json => serde_json::from_str(input).map_err(|err| err.to_string()),
        Format::Yaml => {
            let yaml_value: serde_yaml::Value =
                serde_yaml::from_str(input).map_err(|err| err.to_string())?;
            serde_json::to_value(yaml_value).map_err(|err| err.to_string())
        }
        Format::Toml => {
            let toml_value: toml::Value = toml::from_str(input).map_err(|err| err.to_string())?;
            serde_json::to_value(toml_value).map_err(|err| err.to_string())
        }
    }
}

fn serialize_value(value: &Value, format: Format) -> Result<String, String> {
    match format {
        Format::Json => serde_json::to_string_pretty(value).map_err(|err| err.to_string()),
        Format::Yaml => serde_yaml::to_string(value).map_err(|err| err.to_string()),
        Format::Toml => {
            let toml_value: toml::Value =
                serde_json::from_value(value.clone()).map_err(|err| err.to_string())?;
            toml::to_string_pretty(&toml_value).map_err(|err| err.to_string())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_to_yaml() {
        let input = r#"{"name":"Alice","age":30}"#;
        let output = convert_impl(input, "json", "yaml").unwrap();
        assert!(output.contains("name: Alice"));
        assert!(output.contains("age: 30"));
    }

    #[test]
    fn yaml_to_toml() {
        let input = "name: Alice\nage: 30\n";
        let output = convert_impl(input, "yaml", "toml").unwrap();
        assert!(output.contains("name = \"Alice\""));
        assert!(output.contains("age = 30"));
    }

    #[test]
    fn toml_to_json() {
        let input = "name = \"Alice\"\nage = 30\n";
        let output = convert_impl(input, "toml", "json").unwrap();
        let parsed: Value = serde_json::from_str(&output).unwrap();
        assert_eq!(parsed["name"], "Alice");
        assert_eq!(parsed["age"], 30);
    }
}

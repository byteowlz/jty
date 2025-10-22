import type { Format } from "./formats";

type WasmModule = typeof import("../../json2yaml2toml/pkg/json2yaml2toml.js");

let wasmModule: WasmModule | null = null;
let moduleError: Error | null = null;

const modulePromise: Promise<WasmModule> = import("../../json2yaml2toml/pkg/json2yaml2toml.js")
  .then(async (module) => {
    await module.default();
    wasmModule = module;
    return module;
  })
  .catch((err) => {
    moduleError = err instanceof Error ? err : new Error(String(err));
    throw moduleError;
  });

function requireModule(): WasmModule {
  if (wasmModule) {
    return wasmModule;
  }
  if (moduleError) {
    throw moduleError;
  }
  throw new Error("WASM converter is not ready yet");
}

function toError(err: unknown): Error {
  if (err instanceof Error) {
    return err;
  }
  if (typeof err === "string") {
    return new Error(err);
  }
  return new Error("Unknown conversion error");
}

export async function ensureWasmReady(): Promise<void> {
  await modulePromise;
}

export function convertText(input: string, from: Format, to: Format): string {
  try {
    const module = requireModule();
    return module.convert(input, from, to);
  } catch (err) {
    throw toError(err);
  }
}

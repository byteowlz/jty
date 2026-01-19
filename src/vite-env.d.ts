/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_IMPRESSUM_URL?: string;
  readonly VITE_DATENSCHUTZ_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.css' {
  const content: Record<string, string>
  export default content
}

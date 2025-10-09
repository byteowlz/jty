import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Copy, Download, RefreshCcw, Rows3, ChevronDown, ChevronRight, Plus, Trash2, Moon, Sun } from "lucide-react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { nord, materialLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import yaml from "js-yaml";
import toml from "@iarna/toml";

type Format = "json" | "yaml" | "toml";

function safeStringify(value: any, format: Format): string {
  try {
    if (format === "json") return JSON.stringify(value, null, 2);
    if (format === "yaml") return yaml.dump(value, { indent: 2, lineWidth: 120 });
    if (format === "toml") return toml.stringify(value as any);
    return "";
  } catch {
    return "";
  }
}

function safeParse(text: string, format: Format): any {
  if (format === "json") return JSON.parse(text);
  if (format === "yaml") return yaml.load(text);
  if (format === "toml") return toml.parse(text);
  return null;
}

function setAtPath(root: any, path: (string | number)[], newValue: any) {
  if (path.length === 0) return newValue;
  const [head, ...rest] = path;
  if (Array.isArray(root)) {
    const idx = head as number;
    const clone = root.slice();
    clone[idx] = setAtPath(clone[idx], rest, newValue);
    return clone;
  } else if (typeof root === "object" && root !== null) {
    const clone: any = { ...root };
    clone[head as string] = setAtPath(clone[head as string], rest, newValue);
    return clone;
  }
  return root;
}

function deleteAtPath(root: any, path: (string | number)[]) {
  if (path.length === 0) return undefined;
  const [head, ...rest] = path;
  if (Array.isArray(root)) {
    const idx = head as number;
    if (rest.length === 0) {
      const clone = root.slice();
      clone.splice(idx, 1);
      return clone;
    }
    const clone = root.slice();
    clone[idx] = deleteAtPath(clone[idx], rest);
    return clone;
  } else if (typeof root === "object" && root !== null) {
    if (rest.length === 0) {
      const { [head as string]: _, ...restObj } = root;
      return restObj;
    }
    const clone: any = { ...root };
    clone[head as string] = deleteAtPath(clone[head as string], rest);
    return clone;
  }
  return root;
}

function insertInArray(root: any[], template: any) {
  if (!Array.isArray(root)) return root;
  const clone = root.slice();
  clone.push(template);
  return clone;
}

function inferTemplateFromArray(arr: any[]): any {
  const first = arr.find((v) => v !== null && v !== undefined);
  if (first === undefined) return "";
  if (Array.isArray(first)) return [];
  if (typeof first === "object") return {};
  if (typeof first === "number") return 0;
  if (typeof first === "boolean") return false;
  return "";
}

function isPrimitive(v: any) {
  return (
    typeof v === "string" ||
    typeof v === "number" ||
    typeof v === "boolean" ||
    v === null
  );
}

function KeyLabel({ children, onRename }: { children: React.ReactNode; onRename?: (newName: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(children));

  if (editing && onRename) {
    return (
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          setEditing(false);
          if (value.trim() && value !== children) {
            onRename(value.trim());
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            setEditing(false);
            if (value.trim() && value !== children) {
              onRename(value.trim());
            }
          } else if (e.key === 'Escape') {
            setEditing(false);
            setValue(String(children));
          }
        }}
        className="h-6 text-sm"
        autoFocus
      />
    );
  }

  return (
    <Label
      className="text-sm font-medium text-foreground/70 cursor-pointer hover:text-foreground"
      onClick={() => onRename && setEditing(true)}
    >
      {children}
    </Label>
  );
}

function Section({
  title,
  children,
  defaultOpen = true,
  onDelete,
  onAdd,
  isArray,
  onRename
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  onDelete?: () => void;
  onAdd?: () => void;
  isArray?: boolean;
  onRename?: (newName: string) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);

  return (
    <Card className="mb-3 border-border/50 bg-card/50 backdrop-blur-sm">
      <CardHeader className="py-2 px-3 flex flex-row items-center gap-2">
        <Button variant="ghost" size="sm" className="p-0 h-6 w-6" onClick={() => setOpen((o) => !o)} aria-label={open ? "Collapse" : "Expand"}>
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </Button>
        {editing && onRename ? (
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => {
              setEditing(false);
              if (value.trim() && value !== title) {
                onRename(value.trim());
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setEditing(false);
                if (value.trim() && value !== title) {
                  onRename(value.trim());
                }
              } else if (e.key === 'Escape') {
                setEditing(false);
                setValue(title);
              }
            }}
            className="h-6 text-sm flex-1"
            autoFocus
          />
        ) : (
          <CardTitle
            className="text-sm font-semibold tracking-tight flex-1 cursor-pointer hover:text-primary"
            onClick={() => onRename && setEditing(true)}
          >
            {title}
          </CardTitle>
        )}
        <div className="flex gap-1">
          {isArray && onAdd && (
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-primary hover:text-primary" onClick={onAdd}>
              <Plus className="h-3 w-3" />
            </Button>
          )}
          {onDelete && (
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive hover:text-destructive" onClick={onDelete}>
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
        </div>
      </CardHeader>
      {open && <CardContent className="pt-0 pb-3 px-3">{children}</CardContent>}
    </Card>
  );
}

function PrimitiveField({
  label,
  value,
  onChange,
  type,
  onRenameKey,
}: {
  label: string;
  value: string | number | boolean | null;
  onChange: (v: any) => void;
  type: "string" | "number" | "boolean" | "null";
  onRenameKey?: (newName: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 items-center py-1">
      <KeyLabel onRename={onRenameKey}>{label}</KeyLabel>
      <div className="col-span-2">
        {type === "boolean" ? (
          <div className="flex items-center gap-2">
            <Switch checked={Boolean(value)} onCheckedChange={(v) => onChange(v)} />
            <span className="text-xs text-muted-foreground">{String(value)}</span>
          </div>
        ) : type === "number" ? (
          <Input
            type="number"
            value={String(value)}
            onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
          />
        ) : type === "null" ? (
          <div className="text-sm text-muted-foreground">null</div>
        ) : (
          <Input value={value === null ? "" : String(value)} onChange={(e) => onChange(e.target.value)} />
        )}
      </div>
    </div>
  );
}

function FormFields({
  data,
  path,
  onChange,
  onDelete,
  onRenameKey,
}: {
  data: any;
  path: (string | number)[];
  onChange: (path: (string | number)[], v: any) => void;
  onDelete: (path: (string | number)[]) => void;
  onRenameKey?: (path: (string | number)[], oldKey: string, newKey: string) => void;
}) {
  if (Array.isArray(data)) {
    return (
      <div className="space-y-3">
        {data.map((item, idx) => (
          isPrimitive(item) ? (
            <div key={idx} className="flex items-center gap-2">
              <div className="flex-1">
                <PrimitiveField
                  label=""
                  value={item as any}
                  type={item === null ? "null" : (typeof item as any)}
                  onChange={(nv) => onChange([...path, idx], nv)}
                />
              </div>
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive hover:text-destructive" onClick={() => onDelete([...path, idx])}>
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          ) : (
            <Card key={idx} className="mb-3 border-border/50 bg-card/50 backdrop-blur-sm">
              <CardHeader className="py-2 px-3 flex flex-row items-center justify-end gap-2">
                <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive hover:text-destructive" onClick={() => onDelete([...path, idx])}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              </CardHeader>
              <CardContent className="pt-0 pb-3 px-3">
                <FormFields data={item} path={[...path, idx]} onChange={onChange} onDelete={onDelete} onRenameKey={onRenameKey} />
              </CardContent>
            </Card>
          )
        ))}
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const tmpl = inferTemplateFromArray(data);
              onChange(path, insertInArray(data, tmpl));
            }}
          >
            <Plus className="h-4 w-4 mr-1" /> Add Item
          </Button>
        </div>
      </div>
    );
  }

  if (typeof data === "object" && data !== null) {
    const entries = Object.entries<any>(data);
    return (
      <div className="space-y-2">
        {entries.length === 0 && <div className="text-sm text-muted-foreground">(empty object)</div>}
        {entries.map(([k, v]) => (
          <div key={k}>
            {isPrimitive(v) ? (
              <PrimitiveField
                label={k}
                value={v as any}
                type={v === null ? "null" : (typeof v as any)}
                onChange={(nv) => onChange([...path, k], nv)}
                onRenameKey={onRenameKey ? (newKey) => onRenameKey(path, k, newKey) : undefined}
              />
            ) : (
              <Section
                title={k}
                defaultOpen={true}
                isArray={Array.isArray(v)}
                onAdd={Array.isArray(v) ? () => {
                  const tmpl = inferTemplateFromArray(v);
                  onChange([...path, k], insertInArray(v, tmpl));
                } : undefined}
                onDelete={() => onDelete([...path, k])}
                onRename={onRenameKey ? (newKey) => onRenameKey(path, k, newKey) : undefined}
              >
                <FormFields data={v} path={[...path, k]} onChange={onChange} onDelete={onDelete} onRenameKey={onRenameKey} />
              </Section>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <PrimitiveField
      label={Array.isArray(path) && path.length ? String(path[path.length - 1]) : "Value"}
      value={data}
      type={data === null ? "null" : (typeof data as any)}
      onChange={(nv) => onChange(path, nv)}
    />
  );
}

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("theme") === "dark" ||
        (!localStorage.getItem("theme") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    }
    return false;
  });

  const [zoom, setZoom] = useState(() => {
    if (typeof window !== "undefined") {
      return Number(localStorage.getItem("zoom")) || 100;
    }
    return 100;
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${zoom}%`;
    localStorage.setItem("zoom", String(zoom));
  }, [zoom]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "=") {
        e.preventDefault();
        setZoom((z) => Math.min(200, z + 10));
      } else if ((e.metaKey || e.ctrlKey) && e.key === "-") {
        e.preventDefault();
        setZoom((z) => Math.max(50, z - 10));
      } else if ((e.metaKey || e.ctrlKey) && e.key === "0") {
        e.preventDefault();
        setZoom(100);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);



  const sample = useMemo(
    () => ({
      name: "John Doe",
      age: 32,
      email: "john@example.com",
      newsletter: true,
      address: {
        street: "123 Main St",
        city: "Springfield",
        postalCode: "12345",
        country: "DE",
      },
      children: [
        { name: "Alice", age: 7 },
        { name: "Bob", age: 4 },
      ],
      tags: ["engineer", "parent"],
      notes: null,
    }),
    []
  );

  const [format, setFormat] = useState<Format>("json");
  const [jsonObj, setJsonObj] = useState<any>(sample);
  const [text, setText] = useState<string>(safeStringify(sample, "json"));
  const [parseErr, setParseErr] = useState<string | null>(null);

  const debounceRef = useRef<number | null>(null);
  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      try {
        const parsed = safeParse(text, format);
        if (format === "toml") {
          const preserveOrder = (obj: any, template: any): any => {
            if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
              return obj;
            }
            if (typeof template !== 'object' || template === null || Array.isArray(template)) {
              return obj;
            }
            const result: any = {};
            for (const key of Object.keys(template)) {
              if (key in obj) {
                result[key] = preserveOrder(obj[key], template[key]);
              }
            }
            for (const key of Object.keys(obj)) {
              if (!(key in result)) {
                result[key] = obj[key];
              }
            }
            return result;
          };
          setJsonObj(preserveOrder(parsed, jsonObj));
        } else {
          setJsonObj(parsed);
        }
        setParseErr(null);
      } catch (e: any) {
        setParseErr(e.message);
      }
    }, 250);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [text, format, jsonObj]);

  const setJsonObjAndText = useCallback((obj: any) => {
    setJsonObj(obj);
    setText(safeStringify(obj, format));
  }, [format]);

  const onChangeAtPath = useCallback(
    (path: (string | number)[], v: any) => {
      const updated = setAtPath(jsonObj, path, v);
      setJsonObjAndText(updated);
    },
    [jsonObj, setJsonObjAndText]
  );

  const onDeleteAtPath = useCallback(
    (path: (string | number)[]) => {
      const updated = deleteAtPath(jsonObj, path);
      setJsonObjAndText(updated);
    },
    [jsonObj, setJsonObjAndText]
  );

  const onRenameKey = useCallback(
    (path: (string | number)[], oldKey: string, newKey: string) => {
      if (oldKey === newKey) return;

      const getAtPath = (obj: any, p: (string | number)[]): any => {
        return p.reduce((acc, key) => acc?.[key], obj);
      };

      const parent = getAtPath(jsonObj, path);
      if (typeof parent !== 'object' || parent === null || Array.isArray(parent)) return;

      const { [oldKey]: value } = parent;
      const newParent: any = {};

      for (const key of Object.keys(parent)) {
        if (key === oldKey) {
          newParent[newKey] = value;
        } else {
          newParent[key] = parent[key];
        }
      }

      const updated = setAtPath(jsonObj, path, newParent);
      setJsonObjAndText(updated);
    },
    [jsonObj, setJsonObjAndText]
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [leftWidth, setLeftWidth] = useState<number>(45);
  const draggingRef = useRef(false);

  const onMouseDown = (e: React.MouseEvent) => {
    draggingRef.current = true;
    e.preventDefault();
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!draggingRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    const clamped = Math.min(75, Math.max(25, pct));
    setLeftWidth(clamped);
  };
  const onMouseUp = () => {
    draggingRef.current = false;
  };
  useEffect(() => {
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const beautify = () => setText(safeStringify(safeParse(text, format), format));
  const loadSample = () => setJsonObjAndText(sample);
  const reset = () => setJsonObjAndText({});
  const copy = async () => {
    await navigator.clipboard.writeText(text);
  };
  const download = () => {
    const blob = new Blob([text], { type: `application/${format}` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `data.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const changeFormat = (newFormat: Format) => {
    try {
      setFormat(newFormat);
      setText(safeStringify(jsonObj, newFormat));
    } catch {
      setFormat(newFormat);
    }
  };

  return (
    <div className="h-screen w-full p-4 bg-gradient-to-br from-background via-background to-muted/20">
      <div className="max-w-[1600px] mx-auto h-full flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={darkMode ? "/logo-dark.svg" : "/logo-light.svg"}
              alt="Logo"
              className="h-10 w-10"
            />
            <div>
              <h1 className="text-xl font-bold bg-gradient-to-r from-foreground to-foreground/60 bg-clip-text text-transparent">
                Thinking in Data
              </h1>
              <p className="text-xs text-muted-foreground">JSON · TOML · YAML</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDarkMode(!darkMode)}
              className="rounded-full"
            >
              {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
            <Button variant="secondary" onClick={loadSample}><Rows3 className="h-4 w-4 mr-1" />Sample</Button>
            <Button variant="secondary" onClick={beautify}>Format</Button>
            <Button variant="secondary" onClick={reset}><RefreshCcw className="h-4 w-4 mr-1" />Reset</Button>
            <Button variant="secondary" onClick={copy}><Copy className="h-4 w-4 mr-1" />Copy</Button>
            <Button variant="default" onClick={download} className="bg-gradient-to-r from-primary to-primary/80">
              <Download className="h-4 w-4 mr-1" />Download
            </Button>
          </div>
        </div>

        {parseErr && (
          <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
            <AlertTitle className="text-destructive">Parse Error</AlertTitle>
            <AlertDescription className="font-mono break-all text-destructive/90">{parseErr}</AlertDescription>
          </Alert>
        )}

        <div ref={containerRef} className="relative flex-1 flex rounded-xl overflow-hidden border border-border/50 bg-card/30 backdrop-blur-xl shadow-2xl">
          <div className="h-full" style={{ width: `${leftWidth}%` }}>
            <div className="h-full flex flex-col">
              <div className="h-14 px-4 py-3 flex items-center justify-between border-b border-border/50 bg-muted/20">
                <div className="flex gap-1 p-1 rounded-lg bg-background/50 border border-border/50">
                  {(["json", "toml", "yaml"] as Format[]).map((fmt) => (
                    <button
                      key={fmt}
                      onClick={() => changeFormat(fmt)}
                      className={`px-3 py-1 font-medium rounded-md transition-all ${format === fmt
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                        }`}
                    >
                      {fmt.toUpperCase()}
                    </button>
                  ))}
                </div>
                <span className="text-muted-foreground uppercase tracking-wider" style={{ fontSize: '0.75em' }}>Editor</span>
              </div>
              <div className="flex-1 relative">
                <div className="absolute inset-0 flex">
                  <div className="w-12 bg-muted/30 flex-shrink-0 flex flex-col">
                    <div className="font-mono text-sm text-muted-foreground/50 text-right pr-2 pt-4 pb-4 select-none flex-1" style={{
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                      fontSize: '14px',
                      lineHeight: '21px',
                    }}>
                      {text.split('\n').map((_, i) => (
                        <div key={i} style={{ height: '21px' }}>{i + 1}</div>
                      ))}
                    </div>
                  </div>
                  <div className="flex-1 relative overflow-hidden">
                    <div className="absolute inset-0 overflow-auto editor-scroll" style={{
                      scrollbarWidth: 'thin',
                      scrollbarColor: 'rgb(from var(--muted-foreground) r g b / 0.5) transparent',
                    }}>
                      <div className="relative min-h-full">
                        <textarea
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          className="absolute inset-0 w-full h-full font-mono resize-none bg-transparent outline-none p-4 overflow-hidden"
                          spellCheck={false}
                          placeholder={`Enter ${format.toUpperCase()} here...`}
                          style={{
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                            fontSize: '14px',
                            lineHeight: '21px',
                            color: 'transparent',
                            caretColor: 'var(--foreground)',
                            WebkitTextFillColor: 'transparent',
                          }}
                          onScroll={(e) => {
                            const scrollContainer = e.currentTarget.parentElement?.parentElement;
                            if (scrollContainer) {
                              scrollContainer.scrollTop = e.currentTarget.scrollTop;
                              scrollContainer.scrollLeft = e.currentTarget.scrollLeft;
                            }
                            const lineNumbersContainer = e.currentTarget.parentElement?.parentElement?.parentElement?.previousElementSibling;
                            if (lineNumbersContainer) {
                              (lineNumbersContainer.firstElementChild as HTMLElement).style.transform = `translateY(-${e.currentTarget.scrollTop}px)`;
                            }
                          }}
                        />
                        <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none p-4" style={{
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                          fontSize: '14px',
                          lineHeight: '21px',
                          whiteSpace: 'pre-wrap',
                          wordWrap: 'break-word',
                        }}>
                          <SyntaxHighlighter
                            language={format}
                            style={darkMode ? nord : materialLight}
                            showLineNumbers={false}
                            PreTag="div"
                            CodeTag="div"
                            customStyle={{
                              margin: 0,
                              padding: 0,
                              background: 'transparent',
                              fontSize: '14px',
                              lineHeight: '21px',
                              whiteSpace: 'pre-wrap',
                              wordWrap: 'break-word',
                            }}
                            codeTagProps={{
                              style: {
                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                                fontSize: '14px',
                                lineHeight: '21px',
                                display: 'block',
                              }
                            }}
                          >
                            {text || ' '}
                          </SyntaxHighlighter>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div
            onMouseDown={onMouseDown}
            className="w-1 cursor-col-resize bg-gradient-to-b from-border/30 via-primary/20 to-border/30 hover:w-1.5 hover:from-primary/50 hover:via-primary hover:to-primary/50 transition-all"
          />

          <div className="flex-1">
            <div className="h-full flex flex-col">
              <div className="h-14 px-4 py-3 flex items-center border-b border-border/50 bg-muted/20">
                <span className="text-muted-foreground uppercase tracking-wider" style={{ fontSize: '0.75em' }}>Preview</span>
              </div>
              <div className="flex-1 overflow-hidden p-4">
                <ScrollArea className="h-full">
                  <div className="pr-2">
                    <FormFields data={jsonObj} path={[]} onChange={onChangeAtPath} onDelete={onDeleteAtPath} onRenameKey={onRenameKey} />
                  </div>
                </ScrollArea>
              </div>
            </div>
          </div>
        </div>

        <div className="text-muted-foreground text-center space-y-1 pb-2" style={{ fontSize: '0.75em' }}>
          <p>Switch between JSON, YAML, and TOML formats · Drag the divider to resize · Edit either side for live sync</p>
        </div>
      </div>
    </div>
  );
}

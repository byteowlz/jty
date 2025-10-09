import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Copy, Download, RefreshCcw, Rows3, ChevronDown, ChevronRight, Plus, Trash2, Moon, Sun, Menu, GripVertical } from "lucide-react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { nord, materialLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import yaml from "js-yaml";
import toml from "@iarna/toml";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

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
  isObject,
  onRename,
  onAddField,
  isDraggable,
  dragHandleProps,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  onDelete?: () => void;
  onAdd?: () => void;
  isArray?: boolean;
  isObject?: boolean;
  onRename?: (newName: string) => void;
  onAddField?: () => void;
  isDraggable?: boolean;
  dragHandleProps?: any;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);

  return (
    <Card className="mb-3 border-border/50 bg-card/50 backdrop-blur-sm">
      <CardHeader className="py-2 px-3 flex flex-row items-center gap-2">
        {isDraggable && (
          <div {...dragHandleProps} className="cursor-grab active:cursor-grabbing p-0 h-6 w-6 flex items-center justify-center text-muted-foreground hover:text-foreground">
            <GripVertical className="h-4 w-4" />
          </div>
        )}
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
          {onDelete && (
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive hover:text-destructive" onClick={onDelete}>
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
        </div>
      </CardHeader>
      {open && (
        <>
          <CardContent className="pt-0 pb-0 px-3">{children}</CardContent>
          {(isArray || isObject) && (
            <div 
              className="border-t border-border/50 px-3 py-1.5 flex items-center justify-center cursor-pointer hover:bg-muted/30 transition-colors"
              onClick={isArray ? onAdd : onAddField}
            >
              <Plus className="h-3 w-3 mr-1.5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Add Item</span>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function SortableSection(props: any) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <Section {...props} isDraggable dragHandleProps={listeners} />
    </div>
  );
}

function PrimitiveField({
  label,
  value,
  onChange,
  type,
  onRenameKey,
  onDelete,
}: {
  label: string;
  value: string | number | boolean | null;
  onChange: (v: any) => void;
  type: "string" | "number" | "boolean" | "null";
  onRenameKey?: (newName: string) => void;
  onDelete?: () => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 items-center py-1 group">
      <KeyLabel onRename={onRenameKey}>{label}</KeyLabel>
      <div className="col-span-2">
        {type === "boolean" ? (
          <div className="flex items-center gap-2">
            <Switch checked={Boolean(value)} onCheckedChange={(v) => onChange(v)} />
            <span className="text-xs text-muted-foreground">{String(value)}</span>
            {onDelete && (
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0 ml-auto text-destructive hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity" onClick={onDelete}>
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
        ) : type === "number" ? (
          <div className="relative">
            <Input
              type="number"
              value={String(value)}
              onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
              className="pr-8"
            />
            {onDelete && (
              <Button 
                variant="ghost" 
                size="sm" 
                className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 p-0 text-destructive hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity" 
                onClick={onDelete}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
        ) : type === "null" ? (
          <div className="flex items-center gap-2">
            <div className="text-sm text-muted-foreground">null</div>
            {onDelete && (
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0 ml-auto text-destructive hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity" onClick={onDelete}>
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
        ) : (
          <div className="relative">
            <Input 
              value={value === null ? "" : String(value)} 
              onChange={(e) => onChange(e.target.value)}
              className="pr-8"
            />
            {onDelete && (
              <Button 
                variant="ghost" 
                size="sm" 
                className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 p-0 text-destructive hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity" 
                onClick={onDelete}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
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
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = data.findIndex((_: any, idx: number) => `${path.join('.')}.${idx}` === active.id);
      const newIndex = data.findIndex((_: any, idx: number) => `${path.join('.')}.${idx}` === over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        const newArray = arrayMove(data, oldIndex, newIndex);
        onChange(path, newArray);
      }
    }
  };

  if (Array.isArray(data)) {
    const items = data.map((_: any, idx: number) => `${path.join('.')}.${idx}`);
    
    return (
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={items} strategy={verticalListSortingStrategy}>
          <div className="space-y-3 py-3">
            {data.map((item, idx) => (
              isPrimitive(item) ? (
                <PrimitiveField
                  key={idx}
                  label=""
                  value={item as any}
                  type={item === null ? "null" : (typeof item as any)}
                  onChange={(nv) => onChange([...path, idx], nv)}
                  onDelete={() => onDelete([...path, idx])}
                />
              ) : (
                <SortableSection
                  key={idx}
                  id={`${path.join('.')}.${idx}`}
                  title={`Item ${idx}`}
                  defaultOpen={true}
                  isArray={Array.isArray(item)}
                  isObject={typeof item === "object" && item !== null && !Array.isArray(item)}
                  onAdd={Array.isArray(item) ? () => {
                    const tmpl = inferTemplateFromArray(item);
                    onChange([...path, idx], insertInArray(item, tmpl));
                  } : undefined}
                  onAddField={typeof item === "object" && item !== null && !Array.isArray(item) ? () => {
                    const newKey = `field${Object.keys(item).length + 1}`;
                    onChange([...path, idx], { ...item, [newKey]: "" });
                  } : undefined}
                  onDelete={() => onDelete([...path, idx])}
                >
                  <FormFields data={item} path={[...path, idx]} onChange={onChange} onDelete={onDelete} onRenameKey={onRenameKey} />
                </SortableSection>
              )
            ))}
          </div>
        </SortableContext>
      </DndContext>
    );
  }

  if (typeof data === "object" && data !== null) {
    const entries = Object.entries<any>(data);
    const items = entries.map(([k]) => `${path.join('.')}.${k}`);

    const handleDragEndObject = (event: DragEndEvent) => {
      const { active, over } = event;
      if (over && active.id !== over.id) {
        const keys = entries.map(([k]) => k);
        const oldIndex = keys.findIndex((k) => `${path.join('.')}.${k}` === active.id);
        const newIndex = keys.findIndex((k) => `${path.join('.')}.${k}` === over.id);
        if (oldIndex !== -1 && newIndex !== -1) {
          const newKeys = arrayMove(keys, oldIndex, newIndex);
          const newObj: any = {};
          newKeys.forEach((k) => {
            newObj[k] = data[k];
          });
          onChange(path, newObj);
        }
      }
    };

    return (
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEndObject}>
        <SortableContext items={items} strategy={verticalListSortingStrategy}>
          <div className="space-y-2 py-3">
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
                    onDelete={() => onDelete([...path, k])}
                  />
                ) : (
                  <SortableSection
                    id={`${path.join('.')}.${k}`}
                    title={k}
                    defaultOpen={true}
                    isArray={Array.isArray(v)}
                    isObject={typeof v === "object" && v !== null && !Array.isArray(v)}
                    onAdd={Array.isArray(v) ? () => {
                      const tmpl = inferTemplateFromArray(v);
                      onChange([...path, k], insertInArray(v, tmpl));
                    } : undefined}
                    onAddField={typeof v === "object" && v !== null && !Array.isArray(v) ? () => {
                      const newKey = `field${Object.keys(v).length + 1}`;
                      onChange([...path, k], { ...v, [newKey]: "" });
                    } : undefined}
                    onDelete={() => onDelete([...path, k])}
                    onRename={onRenameKey ? (newKey: string) => onRenameKey(path, k, newKey) : undefined}
                  >
                    <FormFields data={v} path={[...path, k]} onChange={onChange} onDelete={onDelete} onRenameKey={onRenameKey} />
                  </SortableSection>
                )}
              </div>
            ))}
          </div>
        </SortableContext>
      </DndContext>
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
          <div className="hidden md:flex gap-2">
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
          <div className="md:hidden flex gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDarkMode(!darkMode)}
              className="rounded-full"
            >
              {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Menu className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={loadSample}>
                  <Rows3 className="h-4 w-4 mr-2" />
                  Sample
                </DropdownMenuItem>
                <DropdownMenuItem onClick={beautify}>
                  Format
                </DropdownMenuItem>
                <DropdownMenuItem onClick={reset}>
                  <RefreshCcw className="h-4 w-4 mr-2" />
                  Reset
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={copy}>
                  <Copy className="h-4 w-4 mr-2" />
                  Copy
                </DropdownMenuItem>
                <DropdownMenuItem onClick={download}>
                  <Download className="h-4 w-4 mr-2" />
                  Download
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {parseErr && (
          <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
            <AlertTitle className="text-destructive">Parse Error</AlertTitle>
            <AlertDescription className="font-mono break-all text-destructive/90">{parseErr}</AlertDescription>
          </Alert>
        )}

        <div ref={containerRef} className="relative flex-1 flex rounded-xl overflow-hidden border border-border/50 bg-card/30 backdrop-blur-xl shadow-2xl">
          <div className="hidden md:flex h-full" style={{ width: `${leftWidth}%` }}>
            <div className="h-full flex flex-col flex-1">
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
                    <div className="absolute inset-0 overflow-auto editor-scroll">
                      <div className="relative" style={{ minHeight: '100%' }}>
                        <textarea
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          className="absolute inset-0 w-full font-mono resize-none bg-transparent outline-none p-4 overflow-hidden"
                          spellCheck={false}
                          placeholder={`Enter ${format.toUpperCase()} here...`}
                          style={{
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                            fontSize: '14px',
                            lineHeight: '21px',
                            color: 'transparent',
                            caretColor: 'var(--foreground)',
                            WebkitTextFillColor: 'transparent',
                            height: `${Math.max(text.split('\n').length * 21 + 32, window.innerHeight)}px`,
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const textarea = e.currentTarget;
                              const start = textarea.selectionStart;
                              const end = textarea.selectionEnd;
                              const value = textarea.value;
                              const lines = value.substring(0, start).split('\n');
                              const currentLine = lines[lines.length - 1];
                              const indent = currentLine.match(/^\s*/)?.[0] || '';
                              const newText = value.substring(0, start) + '\n' + indent + value.substring(end);
                              setText(newText);
                              setTimeout(() => {
                                textarea.selectionStart = textarea.selectionEnd = start + 1 + indent.length;
                              }, 0);
                            } else if (e.key === 'Tab') {
                              e.preventDefault();
                              const textarea = e.currentTarget;
                              const start = textarea.selectionStart;
                              const end = textarea.selectionEnd;
                              const value = textarea.value;
                              const spaces = '  ';
                              const newText = value.substring(0, start) + spaces + value.substring(end);
                              setText(newText);
                              setTimeout(() => {
                                textarea.selectionStart = textarea.selectionEnd = start + spaces.length;
                              }, 0);
                            }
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
                        <div className="absolute inset-0 w-full overflow-hidden pointer-events-none p-4" style={{
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                          fontSize: '14px',
                          lineHeight: '21px',
                          whiteSpace: 'pre-wrap',
                          wordWrap: 'break-word',
                          height: `${Math.max(text.split('\n').length * 21 + 32, window.innerHeight)}px`,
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
            className="hidden md:block w-1 cursor-col-resize bg-gradient-to-b from-border/30 via-primary/20 to-border/30 hover:w-1.5 hover:from-primary/50 hover:via-primary hover:to-primary/50 transition-all"
          />

          <div className="hidden md:flex flex-1">
            <div className="h-full flex flex-col flex-1">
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

          <Tabs defaultValue="json" className="flex md:hidden flex-col h-full w-full" onValueChange={(v) => {
            if (v !== "preview") {
              changeFormat(v as Format);
            }
          }}>
            <div className="h-14 px-4 py-3 flex items-center justify-center border-b border-border/50 bg-muted/20">
              <TabsList>
                <TabsTrigger value="json">JSON</TabsTrigger>
                <TabsTrigger value="toml">TOML</TabsTrigger>
                <TabsTrigger value="yaml">YAML</TabsTrigger>
                <TabsTrigger value="preview">Preview</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="json" className="flex-1 mt-0 overflow-hidden">
              <div className="h-full flex">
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
                    <div className="absolute inset-0 overflow-auto editor-scroll">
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
            </TabsContent>

            <TabsContent value="toml" className="flex-1 mt-0 overflow-hidden">
              <div className="h-full flex">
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
                    <div className="absolute inset-0 overflow-auto editor-scroll">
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
            </TabsContent>

            <TabsContent value="yaml" className="flex-1 mt-0 overflow-hidden">
              <div className="h-full flex">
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
                    <div className="absolute inset-0 overflow-auto editor-scroll">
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
            </TabsContent>

            <TabsContent value="preview" className="flex-1 mt-0 overflow-hidden p-4">
              <ScrollArea className="h-full">
                <div className="pr-2">
                  <FormFields data={jsonObj} path={[]} onChange={onChangeAtPath} onDelete={onDeleteAtPath} onRenameKey={onRenameKey} />
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>

        <div className="text-muted-foreground text-center space-y-1 pb-2" style={{ fontSize: '0.75em' }}>
          <p>Switch between JSON, YAML, and TOML formats · Drag the divider to resize · Edit either side for live sync</p>
        </div>
      </div>
    </div>
  );
}

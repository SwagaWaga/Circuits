import React, { useEffect, useRef, useState } from 'react';
import { PrimitiveKind } from '../types/circuit';
import { CustomModuleDefinition } from '../types/module';
import { PRIMITIVE_CATALOG, PrimitiveCategory } from '../engine/primitives';
import { useCircuitStore } from '../store/useCircuitStore';
import { useModuleStore } from '../store/useModuleStore';
import {
  ChevronsLeft,
  ChevronsRight,
  Cpu,
  Download,
  Palette,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';

interface PaletteSidebarProps {
  allowedPrimitives?: PrimitiveKind[];
  allowCustomModules?: boolean;
  onEditModule: (mod: CustomModuleDefinition) => void;
}

const CATEGORY_ORDER: Array<{ id: PrimitiveCategory; label: string }> = [
  { id: 'power', label: 'Power & Earth' },
  { id: 'input', label: 'Inputs & Clocks' },
  { id: 'relay', label: 'Relays' },
  { id: 'gate', label: 'Logic Gates' },
  { id: 'output', label: 'Lamps & Displays' },
  { id: 'module', label: 'Module Pins' },
];

export const PaletteSidebar: React.FC<PaletteSidebarProps> = ({
  allowedPrimitives,
  allowCustomModules = true,
  onEditModule,
}) => {
  const mode = useCircuitStore((s) => s.mode);
  const viewport = useCircuitStore((s) => s.viewport);
  const inspectionStack = useCircuitStore((s) => s.inspectionStack);
  const modules = useModuleStore((s) => s.modules);

  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<'primitives' | 'modules'>('primitives');
  const [search, setSearch] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  const isPeeking = inspectionStack.length > 0;
  const showModulesTab = mode === 'sandbox' || allowCustomModules;
  const moduleList = Object.values(modules).sort((a, b) => b.updatedAt - a.updatedAt);

  useEffect(() => {
    if (!showModulesTab && tab === 'modules') {
      setTab('primitives');
    }
  }, [showModulesTab, tab]);

  const spawnAtCanvasCenter = (
    kind: PrimitiveKind,
    moduleId?: string,
    label?: string,
  ) => {
    if (isPeeking) return;
    const cx = Math.round((420 - viewport.panX) / viewport.zoom / 20) * 20;
    const cy = Math.round((250 - viewport.panY) / viewport.zoom / 20) * 20;
    useCircuitStore.getState().addComponent({
      kind,
      moduleId,
      label,
      x: cx,
      y: cy,
      rotation: 0,
      initialValue: kind === 'VCC' ? 1 : 0,
      clockHalfPeriod: kind === 'CLOCK' ? 8 : undefined,
    });
  };

  const handleDragStart = (
    e: React.DragEvent,
    kind: PrimitiveKind,
    moduleId?: string,
    label?: string,
  ) => {
    if (isPeeking) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData(
      'application/x-code-component',
      JSON.stringify({ kind, moduleId, label }),
    );
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleExportModules = () => {
    const json = useModuleStore.getState().exportModulesJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'code_custom_modules.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportModules = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      const res = useModuleStore.getState().importModulesJson(txt);
      if (res.error) alert(res.error);
    });
    e.target.value = '';
  };

  const allowedSet = allowedPrimitives ? new Set(allowedPrimitives) : null;

  if (collapsed) {
    return (
      <aside
        className="w-9 border-r flex flex-col items-center py-2 shrink-0 select-none"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          title="Expand Component Palette"
          onClick={() => setCollapsed(false)}
          className="p-1.5 rounded-md border hover:opacity-80"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
        <span
          className="mt-4 text-[10px] font-mono-label uppercase tracking-widest"
          style={{
            writingMode: 'vertical-rl',
            color: 'var(--text-muted)',
          }}
        >
          Parts
        </span>
      </aside>
    );
  }

  return (
    <aside
      className="w-[208px] border-r flex flex-col shrink-0 select-none overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Header / Tabs + Collapse Button */}
      <div
        className="flex items-center border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {showModulesTab ? (
          <div className="flex-1 grid grid-cols-2 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setTab('primitives')}
              className="py-2 text-center border-b-2 transition-colors"
              style={{
                borderColor:
                  tab === 'primitives' ? 'var(--accent-crimson)' : 'transparent',
                color:
                  tab === 'primitives'
                    ? 'var(--accent-crimson)'
                    : 'var(--text-secondary)',
              }}
            >
              Parts
            </button>
            <button
              type="button"
              onClick={() => setTab('modules')}
              className="py-2 text-center border-b-2 transition-colors flex items-center justify-center gap-1"
              style={{
                borderColor:
                  tab === 'modules' ? 'var(--accent-crimson)' : 'transparent',
                color:
                  tab === 'modules'
                    ? 'var(--accent-crimson)'
                    : 'var(--text-secondary)',
              }}
            >
              <span>Chips</span>
              <span
                className="px-1 rounded text-[9.5px] font-mono-label"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-secondary)',
                }}
              >
                {moduleList.length}
              </span>
            </button>
          </div>
        ) : (
          <div className="flex-1 px-2.5 py-2 text-[11px] font-semibold truncate">
            Parts
          </div>
        )}

        <button
          type="button"
          title="Collapse Palette"
          onClick={() => setCollapsed(true)}
          className="p-2 border-l hover:opacity-75"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <ChevronsLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Compact Search (when Sandbox or many items) */}
      {(mode === 'sandbox' || (allowedPrimitives?.length ?? 0) >= 8 || tab === 'modules') && (
        <div className="p-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div
            className="flex items-center gap-1.5 px-2 py-1 rounded border"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <Search className="w-3 h-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'primitives' ? 'Filter…' : 'Filter chips…'}
              className="w-full bg-transparent text-[11px] outline-none"
            />
          </div>
        </div>
      )}

      {/* Compact 2-Column Tile Grid for Primitives */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {tab === 'primitives' ? (
          CATEGORY_ORDER.map((cat) => {
            const items = Object.values(PRIMITIVE_CATALOG).filter((meta) => {
              if (meta.kind === 'CUSTOM_MODULE' || meta.kind === 'JUNCTION') return false;
              if (meta.category !== cat.id) return false;
              if (mode === 'campaign' && allowedSet && !allowedSet.has(meta.kind)) {
                return false;
              }
              if (search.trim()) {
                const q = search.toLowerCase();
                return (
                  meta.name.toLowerCase().includes(q) ||
                  meta.shortLabel.toLowerCase().includes(q)
                );
              }
              return true;
            });

            if (items.length === 0) return null;

            return (
              <div key={cat.id}>
                <div
                  className="text-[9.5px] font-bold uppercase tracking-wider px-0.5 mb-1"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {cat.label}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {items.map((meta) => (
                    <button
                      key={meta.kind}
                      type="button"
                      draggable={!isPeeking}
                      onDragStart={(e) => handleDragStart(e, meta.kind)}
                      onClick={() => spawnAtCanvasCenter(meta.kind)}
                      title={`${meta.name} (${meta.pins.length} pins): ${meta.description}`}
                      className="flex flex-col items-center justify-center gap-1 p-1.5 rounded-lg border cursor-grab active:cursor-grabbing hover:shadow-sm transition-all text-center min-w-0"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <span
                        className="px-1.5 py-0.5 rounded font-mono-label text-[10px] font-bold border"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--accent-crimson)',
                        }}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="text-[10.5px] font-medium leading-tight truncate w-full">
                        {meta.name
                          .replace(' Gate', '')
                          .replace(' (SPDT)', '')
                          .replace(' Battery', '')
                          .replace(' Ground', ' GND')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })
        ) : (
          <div className="space-y-2">
            {mode === 'sandbox' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleExportModules}
                  disabled={moduleList.length === 0}
                  className="flex-1 px-1.5 py-1 rounded border text-[10.5px] font-medium flex items-center justify-center gap-1 disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Download className="w-3 h-3" />
                  <span>Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => importRef.current?.click()}
                  className="flex-1 px-1.5 py-1 rounded border text-[10.5px] font-medium flex items-center justify-center gap-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Upload className="w-3 h-3" />
                  <span>Import</span>
                </button>
                <input
                  ref={importRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportModules}
                  className="hidden"
                />
              </div>
            )}

            {moduleList.length === 0 ? (
              <div
                className="p-3 rounded-lg border border-dashed text-center text-[11px] space-y-1"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <Cpu className="w-5 h-5 mx-auto opacity-60" />
                <div>No custom chips yet</div>
              </div>
            ) : (
              moduleList
                .filter((m) => {
                  if (!search.trim()) return true;
                  const q = search.toLowerCase();
                  return (
                    m.name.toLowerCase().includes(q) ||
                    m.shortLabel.toLowerCase().includes(q)
                  );
                })
                .map((mod) => (
                  <div
                    key={mod.id}
                    draggable={!isPeeking}
                    onDragStart={(e) =>
                      handleDragStart(e, 'CUSTOM_MODULE', mod.id, mod.name)
                    }
                    className="p-2 rounded-lg border cursor-grab active:cursor-grabbing hover:shadow-sm flex items-center justify-between gap-1.5"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div
                      onClick={() =>
                        spawnAtCanvasCenter('CUSTOM_MODULE', mod.id, mod.name)
                      }
                      className="flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className="px-1.5 py-0.5 rounded font-mono-label text-[9.5px] font-bold border shrink-0"
                        style={{
                          backgroundColor: mod.fillColor,
                          borderColor: mod.accentColor,
                          color: '#1e1b18',
                        }}
                      >
                        {mod.shortLabel}
                      </span>
                      <span className="text-[11px] font-semibold truncate">{mod.name}</span>
                    </div>

                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        title="Edit IC Shape & Pins"
                        onClick={() => onEditModule(mod)}
                        className="p-1 rounded hover:bg-black/5"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Palette className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete Module"
                        onClick={() => {
                          if (confirm(`Delete "${mod.name}"?`)) {
                            useModuleStore.getState().deleteModule(mod.id);
                          }
                        }}
                        className="p-1 rounded hover:bg-black/5"
                        style={{ color: 'var(--accent-crimson)' }}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

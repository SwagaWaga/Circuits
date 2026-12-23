import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BoardState, PinEdge } from '../types/circuit';
import {
  CustomModuleDefinition,
  ModulePinConfig,
  ModuleShape,
} from '../types/module';
import { buildModuleDefinition } from '../engine/modulePackager';
import { renderCircuitCanvas } from '../canvas/renderer';
import { useCircuitStore } from '../store/useCircuitStore';
import { useModuleStore } from '../store/useModuleStore';
import { ArrowDown, ArrowUp, Check, Package, X } from 'lucide-react';

interface ModuleStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Either packaging a candidate board OR editing an existing CustomModuleDefinition */
  initialCandidate?: {
    board: BoardState;
    pins: ModulePinConfig[];
    warnings: string[];
    suggestedName?: string;
    suggestedShortLabel?: string;
    selectedComponentIds?: string[];
  };
  editingModule?: CustomModuleDefinition;
}

const SHAPE_OPTIONS: Array<{ id: ModuleShape; label: string }> = [
  { id: 'ic_rect', label: 'Standard IC' },
  { id: 'compact_square', label: 'Square Cell' },
  { id: 'alu_trapezoid', label: 'ALU Wedge' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'pill', label: 'Rounded Pill' },
  { id: 'logic_block', label: 'Logic Block' },
];

const FILL_SWATCHES = [
  '#fcf9f2',
  '#efe8d7',
  '#e6eef8',
  '#e6f4ea',
  '#fce8e6',
  '#f3e8ff',
];

const ACCENT_SWATCHES = [
  '#1e1b18',
  '#d92b2b',
  '#1d4ed8',
  '#15803d',
  '#b45309',
  '#7c3aed',
];

export const ModuleStudioModal: React.FC<ModuleStudioModalProps> = ({
  isOpen,
  onClose,
  initialCandidate,
  editingModule,
}) => {
  const theme = useCircuitStore((s) => s.theme);
  const modules = useModuleStore((s) => s.modules);
  const saveModule = useModuleStore((s) => s.saveModule);

  const [name, setName] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [description, setDescription] = useState('');
  const [shape, setShape] = useState<ModuleShape>('ic_rect');
  const [fillColor, setFillColor] = useState('#fcf9f2');
  const [accentColor, setAccentColor] = useState('#d92b2b');
  const [pins, setPins] = useState<ModulePinConfig[]>([]);
  const [replaceOnBoard, setReplaceOnBoard] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingModule) {
      setName(editingModule.name);
      setShortLabel(editingModule.shortLabel);
      setDescription(editingModule.description ?? '');
      setShape(editingModule.shape);
      setFillColor(editingModule.fillColor);
      setAccentColor(editingModule.accentColor);
      setPins(editingModule.pins.map((p) => ({ ...p })));
      setReplaceOnBoard(false);
    } else if (initialCandidate) {
      setName(initialCandidate.suggestedName || 'My Custom Chip');
      setShortLabel(initialCandidate.suggestedShortLabel || 'CHIP');
      setDescription('');
      setShape('ic_rect');
      setFillColor('#fcf9f2');
      setAccentColor('#d92b2b');
      setPins(initialCandidate.pins.map((p) => ({ ...p })));
      setReplaceOnBoard(
        Boolean(
          initialCandidate.selectedComponentIds &&
            initialCandidate.selectedComponentIds.length > 0,
        ),
      );
    }
  }, [isOpen, editingModule, initialCandidate]);

  const previewModule = useMemo<CustomModuleDefinition>(() => {
    const board = editingModule?.board ??
      initialCandidate?.board ?? { id: 'prev', name: 'Preview', components: [], wires: [] };
    return {
      id: editingModule?.id ?? '__preview__',
      name: name || 'Preview',
      shortLabel: shortLabel || 'CHIP',
      description,
      shape,
      fillColor,
      accentColor,
      pins,
      board,
      createdAt: 0,
      updatedAt: 0,
    };
  }, [
    editingModule,
    initialCandidate,
    name,
    shortLabel,
    description,
    shape,
    fillColor,
    accentColor,
    pins,
  ]);

  // Live Canvas preview of the packaged IC chip
  useEffect(() => {
    if (!isOpen) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = 280;
    const h = 210;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const previewBoard: BoardState = {
      id: 'preview_host',
      name: 'Preview',
      components: [
        {
          id: 'preview_comp',
          kind: 'CUSTOM_MODULE',
          moduleId: previewModule.id,
          x: 0,
          y: 0,
          rotation: 0,
        },
      ],
      wires: [],
    };
    renderCircuitCanvas(ctx, w, h, {
      board: previewBoard,
      runtime: null,
      registry: { ...modules, [previewModule.id]: previewModule },
      viewport: { panX: w / 2, panY: h / 2, zoom: 1.05 },
      theme,
      showHiddenRails: false,
      selectedComponentIds: new Set(),
      selectedWireId: null,
      hoveredPin: null,
      hoveredComponentId: null,
      wireDraft: null,
      marqueeBox: null,
      animTimeMs: 0,
      isSimRunning: false,
    });
  }, [isOpen, previewModule, modules, theme]);

  if (!isOpen) return null;

  const updatePin = (pinId: string, patch: Partial<ModulePinConfig>) => {
    setPins((prev) =>
      prev.map((p) => (p.id === pinId ? { ...p, ...patch } : p)),
    );
  };

  const movePinOrder = (pinId: string, dir: -1 | 1) => {
    setPins((prev) => {
      const target = prev.find((p) => p.id === pinId);
      if (!target) return prev;
      const sameEdge = prev
        .filter((p) => p.edge === target.edge)
        .sort((a, b) => a.order - b.order);
      const idx = sameEdge.findIndex((p) => p.id === pinId);
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= sameEdge.length) return prev;
      const swapped = [...sameEdge];
      [swapped[idx], swapped[swapIdx]] = [swapped[swapIdx], swapped[idx]];
      const orderMap = new Map(swapped.map((p, i) => [p.id, i]));
      return prev.map((p) =>
        orderMap.has(p.id) ? { ...p, order: orderMap.get(p.id)! } : p,
      );
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const board = editingModule?.board ?? initialCandidate?.board;
    if (!board) return;

    const { module, error: buildErr } = buildModuleDefinition(
      {
        id: editingModule?.id,
        name,
        shortLabel,
        description,
        shape,
        fillColor,
        accentColor,
        pins,
        board,
      },
      modules,
    );

    if (buildErr || !module) {
      setError(buildErr ?? 'Failed to build module.');
      return;
    }

    saveModule(module);

    if (
      !editingModule &&
      replaceOnBoard &&
      initialCandidate?.selectedComponentIds &&
      initialCandidate.selectedComponentIds.length > 0
    ) {
      useCircuitStore
        .getState()
        .replaceComponentsWithModule(initialCandidate.selectedComponentIds, module);
    }

    onClose();
  };

  const warnings = initialCandidate?.warnings ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
      <form
        onSubmit={handleSave}
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-ink)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5" style={{ color: 'var(--accent-crimson)' }} />
            <div>
              <h2 className="text-base font-bold leading-tight">
                {editingModule ? 'Edit Custom Module Appearance & Pins' : 'IC Packaging Studio'}
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Abstract your circuit into a reusable, isolated integrated circuit chip
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:opacity-75"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Left column: Identity + Visual Preview + Shape/Color */}
          <div className="md:col-span-5 flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">Module Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Edge D-FF"
                  className="w-full px-2.5 py-1.5 rounded-md border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Short Label</label>
                <input
                  type="text"
                  required
                  maxLength={8}
                  value={shortLabel}
                  onChange={(e) => setShortLabel(e.target.value)}
                  placeholder="D-FF"
                  className="w-full px-2.5 py-1.5 rounded-md border text-sm font-mono-label outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>
            </div>

            {/* Live Canvas Preview */}
            <div
              className="rounded-lg border overflow-hidden flex flex-col items-center"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
              }}
            >
              <div
                className="w-full px-3 py-1.5 border-b flex items-center justify-between text-[11px] font-mono-label"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>LIVE CHIP PREVIEW</span>
                <span>{pins.length} PINS</span>
              </div>
              <canvas ref={previewCanvasRef} className="w-[280px] h-[210px]" />
            </div>

            {/* Shape Picker */}
            <div>
              <label className="block text-xs font-semibold mb-1.5">IC Silhouette</label>
              <div className="grid grid-cols-3 gap-1.5">
                {SHAPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setShape(opt.id)}
                    className="px-2 py-1.5 rounded-md border text-xs font-medium transition-colors"
                    style={{
                      backgroundColor:
                        shape === opt.id ? 'var(--accent-crimson-soft)' : 'var(--bg-canvas)',
                      borderColor:
                        shape === opt.id ? 'var(--accent-crimson)' : 'var(--border-subtle)',
                      color:
                        shape === opt.id ? 'var(--accent-crimson)' : 'var(--text-primary)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Colors */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Body Fill</label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {FILL_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFillColor(c)}
                      className="w-6 h-6 rounded-full border-2"
                      style={{
                        backgroundColor: c,
                        borderColor:
                          fillColor === c ? 'var(--accent-crimson)' : 'var(--border-subtle)',
                      }}
                    />
                  ))}
                  <input
                    type="color"
                    value={fillColor}
                    onChange={(e) => setFillColor(e.target.value)}
                    className="w-6 h-6 rounded cursor-pointer border-0 p-0 bg-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Accent Trim</label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {ACCENT_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAccentColor(c)}
                      className="w-6 h-6 rounded-full border-2"
                      style={{
                        backgroundColor: c,
                        borderColor:
                          accentColor === c ? 'var(--text-primary)' : 'transparent',
                      }}
                    />
                  ))}
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-6 h-6 rounded cursor-pointer border-0 p-0 bg-transparent"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right column: Pin Edge & Label Editor */}
          <div className="md:col-span-7 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold">
                Pin Placement, Edge &amp; Order ({pins.length})
              </label>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Use Q̄, Clk, Cin, Sum, etc.
              </span>
            </div>

            {warnings.length > 0 && (
              <div
                className="p-2.5 rounded-md border text-xs"
                style={{
                  borderColor: 'var(--accent-amber)',
                  backgroundColor: 'rgba(180, 83, 9, 0.08)',
                  color: 'var(--accent-amber)',
                }}
              >
                {warnings.map((w, i) => (
                  <div key={i}>• {w}</div>
                ))}
              </div>
            )}

            <div
              className="border rounded-lg overflow-hidden divide-y max-h-[330px] overflow-y-auto"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
              }}
            >
              {pins.length === 0 ? (
                <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No external pins detected. Add Toggle Switches / Module In and LEDs / Module Out on your board.
                </div>
              ) : (
                pins.map((pin) => (
                  <div
                    key={pin.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span
                      className="px-1.5 py-0.5 rounded font-mono-label text-[10px] font-bold uppercase w-11 text-center"
                      style={{
                        backgroundColor:
                          pin.direction === 'input'
                            ? 'rgba(29, 78, 216, 0.12)'
                            : 'var(--accent-crimson-soft)',
                        color:
                          pin.direction === 'input'
                            ? 'var(--accent-cobalt)'
                            : 'var(--accent-crimson)',
                      }}
                    >
                      {pin.direction === 'input' ? 'IN' : 'OUT'}
                    </span>

                    <input
                      type="text"
                      value={pin.label}
                      maxLength={10}
                      onChange={(e) => updatePin(pin.id, { label: e.target.value })}
                      className="w-24 px-2 py-1 rounded border font-mono-label text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />

                    <select
                      value={pin.edge}
                      onChange={(e) =>
                        updatePin(pin.id, { edge: e.target.value as PinEdge })
                      }
                      className="px-2 py-1 rounded border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <option value="left">Left Edge</option>
                      <option value="right">Right Edge</option>
                      <option value="top">Top Edge</option>
                      <option value="bottom">Bottom Edge</option>
                    </select>

                    <div className="ml-auto flex items-center gap-1">
                      <button
                        type="button"
                        title="Move Up on Edge"
                        onClick={() => movePinOrder(pin.id, -1)}
                        className="p-1 rounded border hover:opacity-80"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Move Down on Edge"
                        onClick={() => movePinOrder(pin.id, 1)}
                        className="p-1 rounded border hover:opacity-80"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Notes / Datasheet (optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Positive edge-triggered master-slave flip-flop"
                className="w-full px-2.5 py-1.5 rounded-md border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </div>

            {!editingModule &&
              initialCandidate?.selectedComponentIds &&
              initialCandidate.selectedComponentIds.length > 0 && (
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={replaceOnBoard}
                    onChange={(e) => setReplaceOnBoard(e.target.checked)}
                  />
                  <span>
                    Replace selected {initialCandidate.selectedComponentIds.length} components on
                    board with this new packaged module
                  </span>
                </label>
              )}

            {error && (
              <div
                className="p-2.5 rounded-md border text-xs font-medium"
                style={{
                  borderColor: 'var(--accent-crimson)',
                  backgroundColor: 'var(--accent-crimson-soft)',
                  color: 'var(--accent-crimson)',
                }}
              >
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex items-center justify-end gap-2.5"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md border text-xs font-medium hover:opacity-80"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-md text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm hover:opacity-90"
            style={{ backgroundColor: 'var(--accent-crimson)' }}
          >
            <Check className="w-4 h-4" />
            <span>{editingModule ? 'Save Changes' : 'Save to My Modules'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

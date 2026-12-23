import React, { useEffect, useRef, useState } from 'react';
import { ContextMenuTarget } from '../canvas/CircuitCanvas';
import { CustomModuleDefinition } from '../types/module';
import { useCircuitStore } from '../store/useCircuitStore';
import { useModuleStore } from '../store/useModuleStore';
import { useSimulationStore } from '../store/useSimulationStore';
import {
  Activity,
  ClipboardPaste,
  Copy,
  Eye,
  GitBranch,
  Lock,
  Package,
  Palette,
  RotateCw,
  Tag,
  Trash2,
} from 'lucide-react';

interface ContextMenuProps {
  target: ContextMenuTarget | null;
  onClose: () => void;
  customModulesUnlocked: boolean;
  onPackageBoardOrSelection: () => void;
  onEditModule: (mod: CustomModuleDefinition) => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  target,
  onClose,
  customModulesUnlocked,
  onPackageBoardOrSelection,
  onEditModule,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const mode = useCircuitStore((s) => s.mode);
  const board = useCircuitStore((s) => s.board);
  const selectedComponentIds = useCircuitStore((s) => s.selectedComponentIds);
  const clipboard = useCircuitStore((s) => s.clipboard);
  const inspectionStack = useCircuitStore((s) => s.inspectionStack);
  const modules = useModuleStore((s) => s.modules);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [labelInput, setLabelInput] = useState('');

  useEffect(() => {
    setRenamingId(null);
    if (!target) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [target, onClose]);

  if (!target) return null;

  const isPeeking = inspectionStack.length > 0;
  const canPackage = mode === 'sandbox' || customModulesUnlocked;
  const activeBoard = isPeeking
    ? inspectionStack[inspectionStack.length - 1].definition.board
    : board;
  const comp = target.componentId
    ? activeBoard.components.find((c) => c.id === target.componentId)
    : undefined;
  const wire = target.wireId
    ? activeBoard.wires.find((w) => w.id === target.wireId)
    : undefined;
  const customDef =
    comp?.kind === 'CUSTOM_MODULE' && comp.moduleId
      ? modules[comp.moduleId]
      : undefined;

  const menuX = Math.min(target.screenX, window.innerWidth - 240);
  const menuY = Math.min(target.screenY, window.innerHeight - 340);

  const submitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (renamingId) {
      useCircuitStore.getState().renameComponent(renamingId, labelInput);
    }
    onClose();
  };

  return (
    <div
      ref={menuRef}
      style={{
        left: menuX,
        top: menuY,
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-ink)',
        color: 'var(--text-primary)',
      }}
      className="fixed z-50 w-56 rounded-lg border shadow-xl py-1.5 text-xs"
    >
      {renamingId ? (
        <form onSubmit={submitRename} className="p-2 flex flex-col gap-2">
          <label className="font-semibold text-[11px]">Pin / Component Label</label>
          <input
            autoFocus
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            className="px-2 py-1 rounded border text-xs outline-none"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="px-2 py-1 rounded border text-[11px]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-2.5 py-1 rounded text-[11px] font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-crimson)' }}
            >
              Apply
            </button>
          </div>
        </form>
      ) : (
        <>
          {comp && isPeeking && customDef && (
            <button
              type="button"
              onClick={() => {
                const parentPath =
                  inspectionStack[inspectionStack.length - 1].instancePath;
                useCircuitStore.getState().pushInspection({
                  instancePath: [...parentPath, comp.id],
                  moduleId: customDef.id,
                  title: comp.label || customDef.name,
                  definition: customDef,
                });
                onClose();
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 font-semibold"
              style={{ color: 'var(--accent-crimson)' }}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Peek Inside (Live)</span>
            </button>
          )}

          {comp && !isPeeking && (
            <>
              {comp.locked && (
                <div
                  className="px-3 py-1.5 flex items-center gap-1.5 text-[11px] border-b mb-1"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Lock className="w-3 h-3" />
                  <span>Locked Level Fixture</span>
                </div>
              )}

              {!comp.locked && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = selectedComponentIds.includes(comp.id)
                        ? selectedComponentIds
                        : [comp.id];
                      useCircuitStore.getState().rotateComponents(ids);
                      onClose();
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Rotate 90° (R)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(comp.id);
                      setLabelInput(comp.label ?? '');
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>Rename Label / Pin</span>
                  </button>
                </>
              )}

              {comp.kind === 'CLOCK' && (
                <div
                  className="px-3 py-1.5 border-y my-1"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="text-[10px] font-semibold uppercase mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Clock Half-Period (Ticks)
                  </div>
                  <div className="flex gap-1">
                    {[2, 4, 8, 16, 32].map((hp) => (
                      <button
                        key={hp}
                        type="button"
                        onClick={() => {
                          useCircuitStore.getState().setClockHalfPeriod(comp.id, hp);
                          onClose();
                        }}
                        className="px-1.5 py-0.5 rounded border font-mono-label text-[10px]"
                        style={{
                          borderColor:
                            (comp.clockHalfPeriod ?? 8) === hp
                              ? 'var(--accent-crimson)'
                              : 'var(--border-subtle)',
                          color:
                            (comp.clockHalfPeriod ?? 8) === hp
                              ? 'var(--accent-crimson)'
                              : 'var(--text-primary)',
                        }}
                      >
                        {hp}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {customDef && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      useCircuitStore.getState().pushInspection({
                        instancePath: ['root', comp.id],
                        moduleId: customDef.id,
                        title: comp.label || customDef.name,
                        definition: customDef,
                      });
                      onClose();
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 font-semibold"
                    style={{ color: 'var(--accent-crimson)' }}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Peek Inside (Live)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onEditModule(customDef);
                      onClose();
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Customize IC Shape &amp; Pins</span>
                  </button>
                </>
              )}
            </>
          )}

          {target.pin && !isPeeking && mode === 'sandbox' && (
            <button
              type="button"
              onClick={() => {
                const c = board.components.find(
                  (item) => item.id === target.pin!.componentId,
                );
                const lbl = `${c?.label || c?.kind || 'Pin'}.${target.pin!.pinId}`;
                useSimulationStore
                  .getState()
                  .addScopeChannel(target.pin!.componentId, target.pin!.pinId, lbl);
                onClose();
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Probe Pin in Oscilloscope</span>
            </button>
          )}

          {comp && !isPeeking && (
            <>
              <button
                type="button"
                onClick={() => {
                  useCircuitStore.getState().copySelection();
                  onClose();
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy (Ctrl+C)</span>
              </button>

              {!comp.locked && (
                <button
                  type="button"
                  onClick={() => {
                    useCircuitStore.getState().deleteSelection();
                    onClose();
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  style={{ color: 'var(--accent-crimson)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete (Del)</span>
                </button>
              )}
            </>
          )}

          {wire && !isPeeking && (
            <>
              <button
                type="button"
                onClick={() => {
                  const pt = target.wireSplitPoint ?? target.worldPos;
                  useCircuitStore.getState().splitWireWithJunction(wire.id, pt);
                  onClose();
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>Add T-Junction Node Here</span>
              </button>
              {wire.waypoints.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    useCircuitStore.getState().updateWireWaypoints(wire.id, [], true);
                    onClose();
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Reset Wire Bends</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  useCircuitStore.getState().deleteSelection();
                  onClose();
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                style={{ color: 'var(--accent-crimson)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Wire</span>
              </button>
            </>
          )}

          {!comp && !wire && !isPeeking && (
            <>
              {clipboard && clipboard.components.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    useCircuitStore.getState().pasteClipboard(40, 40);
                    onClose();
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste Selection (Ctrl+V)</span>
                </button>
              )}
              {canPackage && (
                <button
                  type="button"
                  onClick={() => {
                    onPackageBoardOrSelection();
                    onClose();
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 font-medium"
                >
                  <Package
                    className="w-3.5 h-3.5"
                    style={{ color: 'var(--accent-crimson)' }}
                  />
                  <span>Package Board as Module</span>
                </button>
              )}
            </>
          )}

          {comp && selectedComponentIds.length > 1 && !isPeeking && canPackage && (
            <button
              type="button"
              onClick={() => {
                onPackageBoardOrSelection();
                onClose();
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 border-t mt-1 pt-1.5 hover:bg-black/5 font-medium"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Package
                className="w-3.5 h-3.5"
                style={{ color: 'var(--accent-crimson)' }}
              />
              <span>Package Selection ({selectedComponentIds.length})</span>
            </button>
          )}
        </>
      )}
    </div>
  );
};

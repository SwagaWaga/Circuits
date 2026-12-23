import React from 'react';
import { useCircuitStore } from '../store/useCircuitStore';
import { ArrowLeft, ChevronRight, Cpu, Layers } from 'lucide-react';

export const PeekBreadcrumbBar: React.FC = () => {
  const inspectionStack = useCircuitStore((s) => s.inspectionStack);
  const boardName = useCircuitStore((s) => s.board.name);
  const popInspectionTo = useCircuitStore((s) => s.popInspectionTo);
  const clearInspection = useCircuitStore((s) => s.clearInspection);

  if (inspectionStack.length === 0) return null;

  return (
    <div
      className="px-4 py-1.5 border-b flex items-center justify-between text-xs"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex items-center gap-1.5 overflow-x-auto">
        <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-crimson)' }} />
        <button
          type="button"
          onClick={clearInspection}
          className="px-2 py-0.5 rounded font-medium hover:underline"
          style={{ color: 'var(--text-secondary)' }}
        >
          {boardName || 'Root Board'}
        </button>
        {inspectionStack.map((frame, idx) => {
          const isLast = idx === inspectionStack.length - 1;
          return (
            <React.Fragment key={frame.instancePath.join('/')}>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <button
                type="button"
                onClick={() => popInspectionTo(idx)}
                className="px-2 py-0.5 rounded flex items-center gap-1 font-mono-label"
                style={{
                  backgroundColor: isLast ? 'var(--accent-crimson-soft)' : 'transparent',
                  color: isLast ? 'var(--accent-crimson)' : 'var(--text-primary)',
                  fontWeight: isLast ? 600 : 500,
                }}
              >
                <Cpu className="w-3 h-3" />
                <span>{frame.title}</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => popInspectionTo(inspectionStack.length - 2)}
        className="px-2.5 py-1 rounded border text-xs font-medium flex items-center gap-1 shrink-0 hover:opacity-80"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Parent</span>
      </button>
    </div>
  );
};

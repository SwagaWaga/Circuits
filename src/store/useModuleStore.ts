import { create } from 'zustand';
import { CustomModuleDefinition } from '../types/module';

const STORAGE_KEY = 'code_game_modules_v1';

function loadModules(): Record<string, CustomModuleDefinition> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, CustomModuleDefinition>;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function persistModules(modules: Record<string, CustomModuleDefinition>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(modules));
  } catch {
    // ignore quota errors
  }
}

interface ModuleStoreState {
  modules: Record<string, CustomModuleDefinition>;
  saveModule: (mod: CustomModuleDefinition) => void;
  deleteModule: (moduleId: string) => void;
  importModulesJson: (jsonText: string) => { imported: number; error?: string };
  exportModulesJson: () => string;
}

export const useModuleStore = create<ModuleStoreState>((set, get) => ({
  modules: loadModules(),

  saveModule: (mod) =>
    set((state) => {
      const next = { ...state.modules, [mod.id]: mod };
      persistModules(next);
      return { modules: next };
    }),

  deleteModule: (moduleId) =>
    set((state) => {
      const next = { ...state.modules };
      delete next[moduleId];
      persistModules(next);
      return { modules: next };
    }),

  importModulesJson: (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText);
      const list: CustomModuleDefinition[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.modules)
          ? parsed.modules
          : parsed?.id && parsed?.board
            ? [parsed]
            : Object.values(parsed ?? {});

      const valid = list.filter(
        (m): m is CustomModuleDefinition =>
          Boolean(m && typeof m.id === 'string' && m.board && Array.isArray(m.pins)),
      );
      if (valid.length === 0) {
        return { imported: 0, error: 'No valid custom modules found in JSON.' };
      }

      const next = { ...get().modules };
      for (const m of valid) {
        next[m.id] = m;
      }
      persistModules(next);
      set({ modules: next });
      return { imported: valid.length };
    } catch (err) {
      return {
        imported: 0,
        error: err instanceof Error ? err.message : 'Invalid JSON file.',
      };
    }
  },

  exportModulesJson: () => {
    const mods = Object.values(get().modules);
    return JSON.stringify({ version: 1, modules: mods }, null, 2);
  },
}));

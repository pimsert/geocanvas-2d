import { useEffect, useRef } from 'react';
import { CommandBar } from '../components/CommandBar';
import { GeometryBoard } from '../components/GeometryBoard';
import { Header } from '../components/Header';
import { ObjectExplorer } from '../components/ObjectExplorer';
import { PropertiesInspector } from '../components/PropertiesInspector';
import { StatusBar } from '../components/StatusBar';
import { Toolbar } from '../components/Toolbar';
import type { GeometryEngine } from '../geometry/engine/GeometryEngine';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

export function App() {
  const engineRef = useRef<GeometryEngine | null>(null);

  const theme = useUIStore((s) => s.theme);
  const locale = useUIStore((s) => s.locale);
  const explorerOpen = useUIStore((s) => s.explorerOpen);
  const inspectorOpen = useUIStore((s) => s.inspectorOpen);
  const setActiveTool = useUIStore((s) => s.setActiveTool);

  // Sync dark mode class and document lang attribute
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Trigger board resize when side panels open/close
  useEffect(() => {
    const id = window.setTimeout(() => {
      engineRef.current?.resize();
    }, 30);
    return () => window.clearTimeout(id);
  }, [explorerOpen, inspectorOpen]);

  // Global keyboard shortcuts (Escape, Ctrl/Cmd+Z, Ctrl/Cmd+Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === 'Escape') {
        setActiveTool('select');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        useDocumentStore.getState().undo();
        return;
      }

      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        useDocumentStore.getState().redo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveTool]);

  const handleResetViewport = () => {
    useDocumentStore.getState().resetViewportState();
    engineRef.current?.resetViewport();
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Header onResetViewport={handleResetViewport} />
      <Toolbar />

      <div className="flex-1 flex relative min-h-0 overflow-hidden">
        {/* Left Explorer: inline on desktop, overlay drawer on narrow viewports */}
        {explorerOpen && (
          <div className="absolute inset-y-0 left-0 z-20 lg:static lg:z-auto shadow-lg lg:shadow-none">
            <ObjectExplorer />
          </div>
        )}

        <GeometryBoard engineRef={engineRef} />

        {/* Right Inspector: inline on desktop, overlay drawer on narrow viewports */}
        {inspectorOpen && (
          <div className="absolute inset-y-0 right-0 z-20 lg:static lg:z-auto shadow-lg lg:shadow-none">
            <PropertiesInspector />
          </div>
        )}
      </div>

      <CommandBar />
      <StatusBar />
    </div>
  );
}

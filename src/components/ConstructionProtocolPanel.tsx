import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ListOrdered,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { getDependencyGraph } from '../geometry/dependencies/dependencyGraph';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';
import { formatEvaluatedSummary } from './ObjectExplorer';

export function ConstructionProtocolPanel() {
  const open = useUIStore((s) => s.protocolOpen);
  const setProtocolOpen = useUIStore((s) => s.setProtocolOpen);
  const setPlaybackVisibleIds = useUIStore((s) => s.setPlaybackVisibleIds);
  const selectedId = useUIStore((s) => s.selectedId);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const locale = useUIStore((s) => s.locale);

  const doc = useDocumentStore((s) => s.document);
  const evaluations = useRuntimeStore((s) => s.evaluations);

  const [playbackActive, setPlaybackActive] = useState(false);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(900);

  const isTh = locale === 'th';
  const t = MESSAGES[locale];

  // Deterministic topological order derived purely from GeometryDocument dependencies (NOT undo history)
  const orderedIds = useMemo(() => {
    try {
      return getDependencyGraph(doc).getTopologicalOrder();
    } catch {
      return [...doc.constructionOrder];
    }
  }, [doc]);

  const total = orderedIds.length;

  // Apply non-destructive transient visibility override during playback
  useEffect(() => {
    if (!open || !playbackActive) {
      setPlaybackVisibleIds(null);
      return;
    }
    const clamped = Math.max(0, Math.min(step, total));
    setPlaybackVisibleIds(new Set(orderedIds.slice(0, clamped)));
  }, [open, playbackActive, step, orderedIds, total, setPlaybackVisibleIds]);

  // Bounded playback timer cleaned up on pause or unmount
  useEffect(() => {
    if (!playing || !playbackActive || !open) return;
    const timer = window.setInterval(() => {
      setStep((prev) => {
        if (prev >= total) {
          setPlaying(false);
          return total;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [playing, playbackActive, open, speedMs, total]);

  // Clean up playback visibility when panel unmounts
  useEffect(() => {
    return () => {
      useUIStore.getState().setPlaybackVisibleIds(null);
    };
  }, []);

  if (!open) return null;

  const startPlaybackAt = (nextStep: number) => {
    setPlaybackActive(true);
    setStep(Math.max(0, Math.min(nextStep, total)));
  };

  const exitPlayback = () => {
    setPlaying(false);
    setPlaybackActive(false);
    setPlaybackVisibleIds(null);
  };

  return (
    <aside
      aria-label={isTh ? 'ลำดับการสร้าง (Construction Protocol)' : 'Construction Protocol'}
      data-testid="construction-protocol-panel"
      className="w-72 h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col shrink-0 z-20"
    >
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <ListOrdered className="w-3.5 h-3.5 text-indigo-600" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {isTh ? 'ลำดับการสร้าง' : 'Protocol'} ({total})
          </h2>
        </div>
        <button
          type="button"
          data-testid="btn-close-protocol"
          onClick={() => {
            exitPlayback();
            setProtocolOpen(false);
          }}
          aria-label="Close protocol"
          className="p-1 rounded text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Step-by-Step Playback Controls */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            data-testid="playback-first"
            onClick={() => {
              setPlaying(false);
              startPlaybackAt(0);
            }}
            title={isTh ? 'ขั้นตอนแรก' : 'First step'}
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="playback-prev"
            onClick={() => {
              setPlaying(false);
              startPlaybackAt((playbackActive ? step : total) - 1);
            }}
            title={isTh ? 'ก่อนหน้า' : 'Previous'}
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="playback-play"
            onClick={() => {
              if (!playbackActive) {
                setPlaybackActive(true);
                setStep(0);
                setPlaying(true);
              } else {
                setPlaying((p) => !p);
              }
            }}
            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? (isTh ? 'หยุด' : 'Pause') : isTh ? 'เล่นทีละขั้น' : 'Play'}</span>
          </button>
          <button
            type="button"
            data-testid="playback-next"
            onClick={() => {
              setPlaying(false);
              startPlaybackAt((playbackActive ? step : 0) + 1);
            }}
            title={isTh ? 'ถัดไป' : 'Next'}
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="playback-last"
            onClick={() => {
              setPlaying(false);
              startPlaybackAt(total);
            }}
            title={isTh ? 'ขั้นตอนสุดท้าย' : 'Last step'}
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <input
            type="range"
            data-testid="playback-slider"
            min={0}
            max={total}
            value={playbackActive ? step : total}
            onChange={(e) => {
              setPlaying(false);
              startPlaybackAt(Number(e.target.value));
            }}
            className="flex-1 accent-indigo-600 cursor-pointer"
          />
          <span data-testid="playback-step-label" className="font-mono-math text-slate-600 dark:text-slate-300 shrink-0">
            {playbackActive ? step : total}/{total}
          </span>
          <select
            value={speedMs}
            onChange={(e) => setSpeedMs(Number(e.target.value))}
            className="px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px]"
          >
            <option value={1400}>0.5×</option>
            <option value={900}>1×</option>
            <option value={450}>2×</option>
          </select>
        </div>

        {playbackActive && (
          <button
            type="button"
            data-testid="playback-exit"
            onClick={exitPlayback}
            className="w-full py-1 rounded border border-amber-300 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-[11px] font-medium cursor-pointer"
          >
            {isTh ? 'ออกจากโหมด Playback (คืนค่าแสดงผลเดิม)' : 'Exit Playback (Restore Visibility)'}
          </button>
        )}
      </div>

      {/* Topological Steps List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {orderedIds.map((id, idx) => {
          const obj = doc.objects[id];
          if (!obj) return null;
          const ev = evaluations[id];
          const stepNum = idx + 1;
          const revealed = !playbackActive || stepNum <= step;
          const parentNames = obj.parents
            .map((pid) => doc.objects[pid]?.name)
            .filter(Boolean)
            .join(', ');

          return (
            <button
              key={id}
              type="button"
              data-testid={`protocol-step-${stepNum}`}
              onClick={() => {
                setSelectedId(id);
                if (playbackActive) {
                  setPlaying(false);
                  setStep(stepNum);
                }
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs transition cursor-pointer ${
                selectedId === id
                  ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400'
                  : 'border-slate-200/70 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              } ${!revealed ? 'opacity-40' : ''}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                  {stepNum}. {obj.name}
                </span>
                <span className="text-[10px] text-slate-400 truncate">
                  {t.kinds[obj.kind]}
                </span>
              </div>
              {parentNames && (
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  ← {parentNames}
                </div>
              )}
              <div className="text-[10px] font-mono-math text-slate-500 dark:text-slate-400 truncate">
                {formatEvaluatedSummary(obj, ev)}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

import { History, Redo2, Undo2, X } from 'lucide-react';
import { useDocumentStore } from '../stores/documentStore';
import { useProjectStore } from '../stores/projectStore';
import { useUIStore } from '../stores/uiStore';

export function HistoryPanel() {
  const open = useProjectStore((s) => s.historyOpen);
  const setHistoryOpen = useProjectStore((s) => s.setHistoryOpen);
  const undoStack = useDocumentStore((s) => s.undoStack);
  const redoStack = useDocumentStore((s) => s.redoStack);
  const undo = useDocumentStore((s) => s.undo);
  const redo = useDocumentStore((s) => s.redo);
  const navigateHistoryTo = useDocumentStore((s) => s.navigateHistoryTo);
  const locale = useUIStore((s) => s.locale);

  if (!open) return null;
  const isTh = locale === 'th';

  const redoChronological = [...redoStack].reverse();
  const totalCount = undoStack.length + redoChronological.length;

  return (
    <aside
      aria-label={isTh ? 'ประวัติการทำงาน (History)' : 'History Panel'}
      data-testid="history-panel"
      className="w-60 h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col shrink-0 z-20"
    >
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-indigo-600" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {isTh ? 'ประวัติ' : 'History'} ({undoStack.length}/{totalCount})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setHistoryOpen(false)}
          aria-label="Close history"
          className="p-1 rounded text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => undo()}
          disabled={undoStack.length === 0}
          className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
        >
          <Undo2 className="w-3 h-3" />
          <span>{isTh ? 'เลิกทำ' : 'Undo'}</span>
        </button>
        <button
          type="button"
          onClick={() => redo()}
          disabled={redoStack.length === 0}
          className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
        >
          <Redo2 className="w-3 h-3" />
          <span>{isTh ? 'ทำซ้ำ' : 'Redo'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1 text-xs">
        <button
          type="button"
          data-testid="history-step-0"
          onClick={() => navigateHistoryTo(0)}
          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer ${
            undoStack.length === 0
              ? 'bg-indigo-600 text-white font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          0. {isTh ? 'สถานะเริ่มต้น' : 'Initial State'}
        </button>

        {undoStack.map((cmd, i) => {
          const stepNum = i + 1;
          const isCurrent = stepNum === undoStack.length;
          return (
            <button
              key={`u-${stepNum}`}
              type="button"
              data-testid={`history-step-${stepNum}`}
              onClick={() => navigateHistoryTo(stepNum)}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] truncate cursor-pointer ${
                isCurrent
                  ? 'bg-indigo-600 text-white font-semibold'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {stepNum}. {cmd.description}
            </button>
          );
        })}

        {redoChronological.map((cmd, idx) => {
          const stepNum = undoStack.length + idx + 1;
          return (
            <button
              key={`r-${stepNum}`}
              type="button"
              data-testid={`history-step-${stepNum}`}
              onClick={() => navigateHistoryTo(stepNum)}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] truncate text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {stepNum}. {cmd.description}
            </button>
          );
        })}
      </div>
    </aside>
  );
}

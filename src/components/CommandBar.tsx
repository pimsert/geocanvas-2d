import { useMemo, useState } from 'react';
import { AlertCircle, CornerDownLeft, Terminal } from 'lucide-react';
import { COMMAND_CATALOG, parseAndCompileCommand } from '../mathematics/commandRegistry';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

export function CommandBar() {
  const locale = useUIStore((s) => s.locale);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const document = useDocumentStore((s) => s.document);
  const commitBatchCreate = useDocumentStore((s) => s.commitBatchCreate);
  const updateObject = useDocumentStore((s) => s.updateObject);

  const [value, setValue] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const isTh = locale === 'th';

  const suggestions = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) return [];
    const lastToken = trimmed.split(/[\s=(),+\-*/^]+/).pop() ?? '';
    if (!lastToken || lastToken.length < 1) return [];
    const lower = lastToken.toLowerCase();
    return COMMAND_CATALOG.filter((c) => c.name.toLowerCase().startsWith(lower)).slice(0, 6);
  }, [value]);

  const execute = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    const res = parseAndCompileCommand(trimmed, document);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    if (res.created && res.created.length > 0) {
      const ok = commitBatchCreate(res.created, res.message);
      if (!ok) {
        setErrorMsg(isTh ? 'ไม่สามารถบันทึกคำสั่งได้ (ตรวจสอบการพึ่งพาวงจร)' : 'Failed to commit command (dependency/validation error)');
        return;
      }
    } else if (res.updated) {
      const ok = updateObject(res.updated.id, () => res.updated!);
      if (!ok) {
        setErrorMsg(isTh ? 'ไม่สามารถอัปเดตวัตถุได้' : 'Failed to update object');
        return;
      }
    }

    if (res.selectId) setSelectedId(res.selectId);
    setHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistoryIdx(-1);
    setValue('');
    setErrorMsg(null);
    setShowSuggestions(false);
  };

  return (
    <div
      data-testid="command-bar"
      className="relative bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 py-1.5 shrink-0 z-30"
    >
      {/* Autocomplete popup */}
      {showSuggestions && suggestions.length > 0 && (
        <div
          data-testid="command-suggestions"
          className="absolute bottom-full left-3 mb-1 w-96 max-w-[calc(100%-1.5rem)] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1 z-50"
        >
          {suggestions.map((s) => (
            <button
              key={s.name}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setValue(`${s.name}(`);
                setShowSuggestions(false);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center justify-between gap-2 text-xs cursor-pointer"
            >
              <span className="font-mono-math font-semibold text-indigo-700 dark:text-indigo-300">
                {s.signatures[0]}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isTh ? s.descriptionTh : s.descriptionEn}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div
          data-testid="command-error"
          role="alert"
          className="mb-1 flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400 font-medium"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Terminal className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
        <input
          type="text"
          data-testid="command-input"
          aria-label={isTh ? 'ช่องป้อนคำสั่งคณิตศาสตร์' : 'Mathematical command input'}
          placeholder={
            isTh
              ? 'ป้อนคำสั่ง เช่น A = Point(2, 3), a = Slider(-5, 5, 0.1), f(x) = a*x^2, Rotate(A, 45°, O)'
              : 'Enter command e.g. A = Point(2, 3), a = Slider(-5, 5, 0.1), f(x) = a*x^2, Rotate(A, 45°, O)'
          }
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setErrorMsg(null);
            setShowSuggestions(true);
          }}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              execute();
            } else if (e.key === 'Escape') {
              setShowSuggestions(false);
              setErrorMsg(null);
            } else if (e.key === 'ArrowUp' && history.length > 0) {
              e.preventDefault();
              const nextIdx = Math.min(history.length - 1, historyIdx + 1);
              setHistoryIdx(nextIdx);
              setValue(history[nextIdx] ?? '');
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (historyIdx <= 0) {
                setHistoryIdx(-1);
                setValue('');
              } else {
                const nextIdx = historyIdx - 1;
                setHistoryIdx(nextIdx);
                setValue(history[nextIdx] ?? '');
              }
            }
          }}
          className="flex-1 bg-transparent text-xs font-mono-math text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="button"
          data-testid="command-submit"
          onClick={execute}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer shrink-0"
        >
          <CornerDownLeft className="w-3 h-3" />
          <span>{isTh ? 'รัน' : 'Run'}</span>
        </button>
      </div>
    </div>
  );
}

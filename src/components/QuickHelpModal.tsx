import { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';
import { useUIStore } from '../stores/uiStore';
import { APP_NAME, APP_REPO_URL, APP_VERSION } from '../version';

export function QuickHelpModal() {
  const open = useUIStore((s) => s.helpOpen);
  const setOpen = useUIStore((s) => s.setHelpOpen);
  const locale = useUIStore((s) => s.locale);
  const isTh = locale === 'th';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? 'คู่มือใช้งานด่วนและคีย์ลัด' : 'Quick Help & Keyboard Shortcuts'}
      data-testid="quick-help-modal"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isTh ? 'คู่มือใช้งานด่วน & คีย์ลัด' : 'Quick Help & Keyboard Shortcuts'}
            </h2>
          </div>
          <button
            type="button"
            data-testid="btn-close-help"
            onClick={() => setOpen(false)}
            aria-label={isTh ? 'ปิดหน้าต่างคู่มือ' : 'Close help dialog'}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs text-slate-700 dark:text-slate-200 max-h-[75vh] overflow-y-auto">
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-slate-100">
              {isTh ? 'คีย์ลัดหลัก (Keyboard Shortcuts)' : 'Keyboard Shortcuts'}
            </h3>
            <div className="grid grid-cols-2 gap-1.5 font-mono-math text-[11px]">
              <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Ctrl / ⌘ + Z</div>
              <div className="py-1">{isTh ? 'เลิกทำ (Undo)' : 'Undo'}</div>
              <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Ctrl / ⌘ + Y</div>
              <div className="py-1">{isTh ? 'ทำซ้ำ (Redo)' : 'Redo'}</div>
              <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Esc</div>
              <div className="py-1">{isTh ? 'ยกเลิกเครื่องมือ / ปิดหน้าต่าง' : 'Cancel step / Close dialog'}</div>
              <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Enter</div>
              <div className="py-1">{isTh ? 'ปิดรูปหลายเหลี่ยม / รันคำสั่ง' : 'Finish polygon / Run command'}</div>
            </div>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-slate-100">
              {isTh ? 'ตัวอย่างคำสั่งคณิตศาสตร์ (Command Bar)' : 'Command Bar Examples'}
            </h3>
            <ul className="space-y-1 font-mono-math text-[11px] bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <li>A = (1, 2)</li>
              <li>f(x) = a * x^2 + b * x + c</li>
              <li>d = Distance(A, B)</li>
              <li>c = Circle(A, d / 2)</li>
              <li>T = Rotate(A, pi/4, O)</li>
            </ul>
          </section>

          <section className="space-y-1">
            <h3 className="font-bold text-slate-900 dark:text-slate-100">
              {isTh ? 'การส่งออกภาพวิชาการ (Academic Export)' : 'Academic Export Tips'}
            </h3>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {isTh
                ? 'ใช้ SVG/PNG (300–600 DPI) สำหรับเอกสารทั่วไป, Hybrid PDF เมื่อมีป้ายภาษาไทย/LaTeX และ TikZ/XeLaTeX สำหรับเอกสารวิชาการระดับตีพิมพ์'
                : 'Use SVG/PNG (300–600 DPI) for general documents, Hybrid PDF when Thai/LaTeX labels are present, and TikZ/XeLaTeX for publication-grade papers.'}
            </p>
          </section>

          <section
            data-testid="about-section"
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400"
          >
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              {APP_NAME} — Version {APP_VERSION}
            </div>
            <div>
              {isTh
                ? 'พัฒนาอิสระด้วย React, TypeScript, JSXGraph, KaTeX, Dexie และ jsPDF'
                : 'Independently built with React, TypeScript, JSXGraph, KaTeX, Dexie & jsPDF.'}
            </div>
            <div>
              <a
                href={APP_REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 dark:text-indigo-400 underline hover:opacity-80"
              >
                {APP_REPO_URL}
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

import { Terminal } from 'lucide-react';
import { MESSAGES } from '../i18n/messages';
import { useUIStore } from '../stores/uiStore';

export function CommandBar() {
  const locale = useUIStore((s) => s.locale);
  const t = MESSAGES[locale];

  return (
    <div
      data-testid="command-bar"
      className="h-10 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 flex items-center gap-2 shrink-0"
    >
      <Terminal className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
      <input
        type="text"
        disabled
        aria-label={t.commandBar.label}
        placeholder={t.commandBar.placeholder}
        className="flex-1 bg-transparent text-xs text-slate-500 dark:text-slate-400 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none cursor-not-allowed"
      />
      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
        {t.commandBar.badge}
      </span>
    </div>
  );
}

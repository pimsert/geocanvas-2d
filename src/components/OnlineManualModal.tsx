import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Keyboard,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  loadManualBundle,
  type LoadedManualBundle,
  type RawManualFetcher,
} from '../manual/manualContentLoader';
import { MANUAL_MESSAGES } from '../manual/manualMessages';
import { searchManualIndex } from '../manual/manualSearch';
import { CANONICAL_SECTION_IDS, type ManualLocale } from '../manual/manualTypes';
import { useUIStore } from '../stores/uiStore';
import { APP_NAME, APP_REPO_URL, APP_VERSION } from '../version';
import { ManualRenderer } from './ManualRenderer';

export interface OnlineManualModalProps {
  /** Optional custom fetcher for deterministic unit testing of loading/error states */
  rawFetcher?: RawManualFetcher;
}

type HelpTab = 'manual' | 'quick';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function OnlineManualModal({ rawFetcher }: OnlineManualModalProps = {}) {
  const open = useUIStore((s) => s.helpOpen);
  const presentationMode = useUIStore((s) => s.presentationMode);
  const setOpen = useUIStore((s) => s.setHelpOpen);
  const appLocale = useUIStore((s) => s.locale);

  const visible = open && !presentationMode;

  const [activeTab, setActiveTab] = useState<HelpTab>('manual');
  const [overrideLocale, setOverrideLocale] = useState<ManualLocale | null>(null);
  const manualLocale: ManualLocale = overrideLocale ?? appLocale;
  const [activeSectionId, setActiveSectionId] = useState<string>(CANONICAL_SECTION_IDS[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  const [bundleState, setBundleState] = useState<{
    locale: ManualLocale;
    nonce: number;
    bundle: LoadedManualBundle | null;
    error: string | null;
  } | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const isCurrentRequest =
    bundleState !== null &&
    bundleState.locale === manualLocale &&
    bundleState.nonce === reloadNonce;
  const bundle = isCurrentRequest ? bundleState.bundle : null;
  const loadError = isCurrentRequest ? bundleState.error : null;
  const loading = visible && !isCurrentRequest;

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Capture & restore focus cleanly on modal open/close
  useEffect(() => {
    if (!visible) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, [visible]);

  // Lazy-load canonical Markdown bundle for the chosen manual locale
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const targetLocale = manualLocale;
    const targetNonce = reloadNonce;

    loadManualBundle(targetLocale, rawFetcher)
      .then((loaded) => {
        if (cancelled) return;
        setBundleState({
          locale: targetLocale,
          nonce: targetNonce,
          bundle: loaded,
          error: null,
        });
        // Preserve activeSectionId across language switches whenever present
        setActiveSectionId((prev) =>
          loaded.document.sections.some((s) => s.id === prev)
            ? prev
            : (loaded.document.sections[0]?.id ?? CANONICAL_SECTION_IDS[0])
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setBundleState({
          locale: targetLocale,
          nonce: targetNonce,
          bundle: null,
          error: err instanceof Error ? err.message : 'Failed to load manual',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [visible, manualLocale, rawFetcher, reloadNonce]);

  const handleClose = useCallback(() => {
    setOverrideLocale(null);
    setMobileTocOpen(false);
    setBundleState((prev) => (prev?.error ? null : prev));
    setOpen(false);
  }, [setOpen]);

  // Keyboard Escape dismissal + focus containment inside dialog
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey) {
          if (document.activeElement === first || document.activeElement === dialogRef.current) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [visible, handleClose]);

  const sections = useMemo(() => bundle?.document.sections ?? [], [bundle]);
  const activeIndex = useMemo(
    () => Math.max(0, sections.findIndex((s) => s.id === activeSectionId)),
    [sections, activeSectionId]
  );
  const activeSection = sections[activeIndex] ?? null;

  const searchResults = useMemo(() => {
    if (!bundle || !searchQuery.trim()) return [];
    return searchManualIndex(bundle.searchIndex, searchQuery);
  }, [bundle, searchQuery]);

  const navigateToSection = useCallback((sectionId: string) => {
    setActiveTab('manual');
    setActiveSectionId(sectionId);
    setMobileTocOpen(false);
    contentScrollRef.current?.scrollTo({ top: 0 });
  }, []);

  const handleSwitchManualLocale = useCallback((nextLocale: ManualLocale) => {
    setOverrideLocale(nextLocale);
  }, []);

  if (!visible) return null;

  const msgs = MANUAL_MESSAGES[manualLocale];
  const isTh = manualLocale === 'th';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="online-manual-dialog-title"
      data-testid="quick-help-modal"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={handleClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        data-testid="online-manual-dialog-surface"
        className="w-full max-w-5xl h-[92vh] sm:h-[86vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
            <h2
              id="online-manual-dialog-title"
              className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
            >
              {msgs.dialogTitle}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Tab Switcher: Online Manual vs Quick Help & Shortcuts */}
            <div
              role="tablist"
              aria-label={msgs.dialogTitle}
              className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-medium"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'manual'}
                data-testid="tab-online-manual"
                onClick={() => setActiveTab('manual')}
                className={`px-2.5 py-1 rounded-md cursor-pointer motion-reduce:transition-none transition-colors ${
                  activeTab === 'manual'
                    ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {msgs.tabManual}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'quick'}
                data-testid="tab-quick-help"
                onClick={() => setActiveTab('quick')}
                className={`px-2.5 py-1 rounded-md cursor-pointer motion-reduce:transition-none transition-colors ${
                  activeTab === 'quick'
                    ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {msgs.tabQuickHelp}
              </button>
            </div>

            {/* Manual-Only Language Switcher (does NOT mutate global app locale) */}
            <div
              role="group"
              aria-label={msgs.manualLanguageLabel}
              className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold"
            >
              <button
                type="button"
                data-testid="btn-manual-lang-th"
                aria-pressed={manualLocale === 'th'}
                onClick={() => handleSwitchManualLocale('th')}
                className={`px-2 py-1 cursor-pointer ${
                  manualLocale === 'th'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {msgs.langTh}
              </button>
              <button
                type="button"
                data-testid="btn-manual-lang-en"
                aria-pressed={manualLocale === 'en'}
                onClick={() => handleSwitchManualLocale('en')}
                className={`px-2 py-1 cursor-pointer ${
                  manualLocale === 'en'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {msgs.langEn}
              </button>
            </div>

            <button
              type="button"
              data-testid="btn-close-help"
              onClick={handleClose}
              aria-label={msgs.closeLabel}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'manual' ? (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Desktop Persistent Sidebar + Mobile Collapsible TOC */}
            <aside
              aria-label={msgs.tocHeading}
              className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-col max-h-[42vh] lg:max-h-none"
            >
              {/* Search Box */}
              <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <label htmlFor="online-manual-search" className="sr-only">
                  {msgs.searchLabel}
                </label>
                <div className="relative flex items-center">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="online-manual-search"
                    type="search"
                    data-testid="manual-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={msgs.searchPlaceholder}
                    className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      data-testid="btn-manual-clear-search"
                      onClick={() => setSearchQuery('')}
                      aria-label={msgs.clearSearch}
                      className="absolute right-1.5 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Live region announcing search results count */}
                <div aria-live="polite" className="sr-only">
                  {searchQuery.trim() ? msgs.searchResultsHeading(searchResults.length) : ''}
                </div>

                {/* Mobile TOC Toggle Button */}
                <button
                  type="button"
                  data-testid="btn-mobile-toc-toggle"
                  aria-expanded={mobileTocOpen}
                  onClick={() => setMobileTocOpen((v) => !v)}
                  className="mt-2 w-full lg:hidden flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <span>{mobileTocOpen ? msgs.tocToggleHide : msgs.tocToggleShow}</span>
                  {mobileTocOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Search Results OR Section TOC */}
              <nav
                data-testid="manual-toc-nav"
                aria-label={msgs.tocHeading}
                className={`overflow-y-auto p-2 space-y-1 flex-1 ${
                  mobileTocOpen || searchQuery.trim() ? 'block' : 'hidden lg:block'
                }`}
              >
                {searchQuery.trim() ? (
                  <div data-testid="manual-search-results" className="space-y-1.5">
                    <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {msgs.searchResultsHeading(searchResults.length)}
                    </div>
                    {searchResults.length === 0 ? (
                      <p
                        data-testid="manual-search-empty"
                        className="px-2 py-3 text-xs text-slate-500 dark:text-slate-400"
                      >
                        {msgs.searchNoResults}
                      </p>
                    ) : (
                      searchResults.map((res) => (
                        <button
                          key={res.sectionId}
                          type="button"
                          data-testid={`manual-search-result-${res.sectionId}`}
                          onClick={() => navigateToSection(res.sectionId)}
                          className={`w-full text-left p-2 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${
                            res.sectionId === activeSectionId
                              ? 'border-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <div className="font-semibold truncate">{res.sectionTitle}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {res.matchStart >= 0 ? (
                              <>
                                {res.snippet.slice(0, res.matchStart)}
                                <mark className="bg-amber-200 dark:bg-amber-700/70 text-slate-900 dark:text-slate-100 rounded px-0.5">
                                  {res.snippet.slice(res.matchStart, res.matchStart + res.matchLength)}
                                </mark>
                                {res.snippet.slice(res.matchStart + res.matchLength)}
                              </>
                            ) : (
                              res.snippet
                            )}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                ) : (
                  sections.map((sec) => {
                    const isActive = sec.id === activeSectionId;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        data-testid={`manual-toc-${sec.id}`}
                        aria-current={isActive ? 'location' : undefined}
                        onClick={() => navigateToSection(sec.id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors motion-reduce:transition-none ${
                          isActive
                            ? 'bg-indigo-600 text-white font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                        }`}
                      >
                        {sec.title}
                      </button>
                    );
                  })
                )}
              </nav>
            </aside>

            {/* Main Content Area */}
            <main
              ref={contentScrollRef}
              data-testid="manual-content-pane"
              className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6"
            >
              {loading ? (
                <div
                  data-testid="manual-loading-state"
                  className="h-full flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 py-12"
                >
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <p className="text-xs font-medium">{msgs.loading}</p>
                </div>
              ) : loadError ? (
                <div
                  data-testid="manual-error-state"
                  role="alert"
                  className="max-w-md mx-auto my-8 p-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-center space-y-2.5"
                >
                  <AlertCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 mx-auto" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                    {msgs.loadErrorTitle}
                  </h3>
                  <p className="text-xs text-rose-700 dark:text-rose-300">{msgs.loadErrorBody}</p>
                  <button
                    type="button"
                    data-testid="btn-manual-retry"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{msgs.retry}</span>
                  </button>
                </div>
              ) : activeSection ? (
                <article data-testid={`manual-section-${activeSection.id}`} className="max-w-3xl mx-auto space-y-4">
                  <header className="pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] font-mono-math text-indigo-600 dark:text-indigo-400">
                      {APP_NAME} v{APP_VERSION} · {activeSection.id}
                    </div>
                    <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {activeSection.title}
                    </h1>
                  </header>

                  <ManualRenderer
                    blocks={activeSection.blocks}
                    locale={manualLocale}
                    highlightQuery={searchQuery}
                    onNavigateSection={navigateToSection}
                    onSwitchManualLocale={handleSwitchManualLocale}
                  />

                  {/* Previous / Next Section Navigation */}
                  <footer className="pt-4 mt-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="btn-manual-prev"
                      disabled={activeIndex <= 0}
                      onClick={() => {
                        const prev = sections[activeIndex - 1];
                        if (prev) navigateToSection(prev.id);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{msgs.prevSection}</span>
                    </button>

                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-math">
                      {activeIndex + 1} / {sections.length}
                    </span>

                    <button
                      type="button"
                      data-testid="btn-manual-next"
                      disabled={activeIndex >= sections.length - 1}
                      onClick={() => {
                        const next = sections[activeIndex + 1];
                        if (next) navigateToSection(next.id);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span>{msgs.nextSection}</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </footer>
                </article>
              ) : null}
            </main>
          </div>
        ) : (
          /* Quick Help & Keyboard Shortcuts Tab (Preserves QuickHelpModal workflows & About section) */
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-2xl mx-auto space-y-5 text-xs text-slate-700 dark:text-slate-200">
              <section className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Keyboard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {msgs.quickShortcutsTitle}
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono-math text-[11px]">
                  <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Ctrl / ⌘ + S</div>
                  <div className="py-1">{isTh ? 'บันทึกโครงงาน / ชุดสื่อการสอน' : 'Save Project / Lesson Deck'}</div>
                  <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Ctrl / ⌘ + Shift + S</div>
                  <div className="py-1">{isTh ? 'บันทึกเป็น (Save As)' : 'Save As'}</div>
                  <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Ctrl / ⌘ + Z / Y</div>
                  <div className="py-1">{isTh ? 'เลิกทำ (Undo) / ทำซ้ำ (Redo)' : 'Undo / Redo'}</div>
                  <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Ctrl / ⌘ + A / Shift + Drag</div>
                  <div className="py-1">{isTh ? 'เลือกทั้งหมด / ตีกรอบเลือกหลายวัตถุ' : 'Select All / Marquee Selection'}</div>
                  <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">{isTh ? 'คลิกขวา (ขณะวาด)' : 'Right-click (while drawing)'}</div>
                  <div className="py-1">{isTh ? 'ยกเลิกขั้นตอนและกลับไป เลือก/ลาก ทันที' : 'Cancel tool & switch to Select/Move'}</div>
                  <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Esc / Enter</div>
                  <div className="py-1">{isTh ? 'ปิดหน้าต่าง/ยกเลิก · ปิดรูปหลายเหลี่ยม/รันคำสั่ง' : 'Close/Cancel · Finish polygon/Run command'}</div>
                  <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">← / →</div>
                  <div className="py-1">{isTh ? 'เปลี่ยนสไลด์ในโหมดนำเสนอ' : 'Previous / Next slide in Presentation Mode'}</div>
                </div>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {msgs.quickCommandsTitle}
                </h3>
                <ul className="space-y-1 font-mono-math text-[11px] bg-slate-50 dark:bg-slate-950/60 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <li>A = (1, 2)</li>
                  <li>f(x) = a * x^2 + b * x + c</li>
                  <li>c = Circle(O, s1 + s2)</li>
                  <li>arc1 = CircularArc(O, A, B) · L = ArcLength(arc1)</li>
                  <li>T = Rotate(A, pi/4, O)</li>
                </ul>
              </section>

              <section className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {msgs.quickExportTitle}
                </h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {msgs.quickExportBody}
                </p>
              </section>

              <section
                data-testid="about-section"
                className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400"
              >
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  {APP_NAME} — Version {APP_VERSION}
                </div>
                <div>{msgs.aboutBuiltWith}</div>
                <div>
                  <a
                    href={APP_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 dark:text-indigo-400 underline hover:opacity-80"
                  >
                    {APP_REPO_URL}
                  </a>
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

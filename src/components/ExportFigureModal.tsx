import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, FileCode2, FileImage, FileText, X } from 'lucide-react';
import {
  buildExportScene,
  type ExportOptions,
} from '../export/exportScene';
import type { PdfPageMode, PdfTypographyMode } from '../export/pdfExporter';
import { computePngDimensions, exportSceneToPng } from '../export/pngExporter';
import { ACADEMIC_STYLE_PRESETS, type AcademicStylePresetId } from '../export/stylePresets';
import { exportSceneToSvg, exportSceneToSvgAsync } from '../export/svgExporter';
import {
  exportSceneToTikz,
  type ThaiFontPreset,
  type TikzExportMode,
} from '../export/tikzExporter';
import { containsThaiCharacters } from '../mathematics/latexSafety';
import { useDeckStore } from '../stores/deckStore';
import { useDocumentStore } from '../stores/documentStore';
import { useProjectStore } from '../stores/projectStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

type ExportFormat = 'svg' | 'png' | 'pdf' | 'tikz';

export function ExportFigureModal() {
  const open = useUIStore((s) => s.exportDialogOpen);
  const setOpen = useUIStore((s) => s.setExportDialogOpen);
  const locale = useUIStore((s) => s.locale);
  const activeWorkspace = useUIStore((s) => s.activeWorkspace);
  const activeDeck = useDeckStore((s) => s.activeDeck);
  const activeSlideIndex = useDeckStore((s) => s.activeSlideIndex);
  const doc = useDocumentStore((s) => s.document);
  const boundingBox = useRuntimeStore((s) => s.boundingBox);
  const projectTitle = useProjectStore((s) => s.title);

  const [format, setFormat] = useState<ExportFormat>('svg');
  const [widthMm, setWidthMm] = useState(160);
  const [heightMm, setHeightMm] = useState(120);
  const [boundsMode, setBoundsMode] = useState<'viewport' | 'content'>(
    activeWorkspace === 'deck' ? 'content' : 'viewport'
  );
  const [stylePreset, setStylePreset] = useState<AcademicStylePresetId>('default');
  const [showAxes, setShowAxes] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [includeLabels, setIncludeLabels] = useState(true);
  const [includeAuxiliary, setIncludeAuxiliary] = useState(true);
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [precision, setPrecision] = useState(3);
  const [dpi, setDpi] = useState(300);
  const [pdfPageMode, setPdfPageMode] = useState<PdfPageMode>('figure');
  const [pdfTypographyMode, setPdfTypographyMode] = useState<PdfTypographyMode>('hybrid_labels');
  const [tikzMode, setTikzMode] = useState<TikzExportMode>('standalone_xelatex');
  const [fontPreset, setFontPreset] = useState<ThaiFontPreset>('sarabun');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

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

  const isTh = locale === 'th';

  const exportOpts: ExportOptions = useMemo(
    () => ({
      widthMm,
      heightMm,
      boundsMode,
      padding: 1.0,
      stylePreset,
      showAxes,
      showGrid,
      includeLabels,
      includeAuxiliary,
      transparentBackground,
      precision,
    }),
    [
      widthMm,
      heightMm,
      boundsMode,
      stylePreset,
      showAxes,
      showGrid,
      includeLabels,
      includeAuxiliary,
      transparentBackground,
      precision,
    ]
  );

  const scene = useMemo(
    () => (open ? buildExportScene(doc, exportOpts, boundingBox) : null),
    [open, doc, exportOpts, boundingBox]
  );

  const [preparedSvg, setPreparedSvg] = useState<{ key: string; svg: string }>({ key: '', svg: '' });
  const syncFallbackSvg = useMemo(() => (scene ? exportSceneToSvg(scene) : ''), [scene]);

  useEffect(() => {
    if (!open || !scene) return;
    let cancelled = false;
    const key = syncFallbackSvg;
    void exportSceneToSvgAsync(scene).then((svg) => {
      if (!cancelled) setPreparedSvg({ key, svg });
    });
    return () => {
      cancelled = true;
    };
  }, [open, scene, syncFallbackSvg]);

  const svgCode = preparedSvg.key === syncFallbackSvg ? preparedSvg.svg : syncFallbackSvg;
  const tikzCode = useMemo(
    () =>
      scene && format === 'tikz'
        ? exportSceneToTikz(scene, { mode: tikzMode, precision, fontPreset })
        : '',
    [scene, format, tikzMode, precision, fontPreset]
  );

  if (!open || !scene) return null;

  const pngDims = computePngDimensions(widthMm, heightMm, dpi);
  const activeSlide = activeWorkspace === 'deck' && activeDeck ? activeDeck.slides[activeSlideIndex] : null;
  const exportBaseTitle = activeSlide
    ? `${activeDeck?.title ?? 'deck'}_${activeSlide.title}`
    : projectTitle || 'thaigeo_figure';
  const safeBase = exportBaseTitle.replace(/[^A-Za-z0-9_\u0E00-\u0E7F-]/g, '_');

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownload = async () => {
    setStatusMsg(null);
    if (format === 'svg') {
      const finalSvg = await exportSceneToSvgAsync(scene);
      triggerDownload(new Blob([finalSvg], { type: 'image/svg+xml;charset=utf-8' }), `${safeBase}.svg`);
      setStatusMsg({ kind: 'ok', text: `Exported ${safeBase}.svg (${finalSvg.length} bytes)` });
      return;
    }
    if (format === 'png') {
      const res = await exportSceneToPng(scene, dpi);
      if (!res.ok) {
        setStatusMsg({ kind: 'error', text: res.message });
        return;
      }
      triggerDownload(res.blob, `${safeBase}_${dpi}dpi.png`);
      setStatusMsg({
        kind: 'ok',
        text: `Exported PNG ${res.widthPx}×${res.heightPx} px @ ${res.dpi} DPI (${res.bytes.length} bytes)`,
      });
      return;
    }
    if (format === 'pdf') {
      const { exportSceneToVectorPdfAsync } = await import('../export/pdfExporter');
      const res = await exportSceneToVectorPdfAsync(scene, {
        pageMode: pdfPageMode,
        marginMm: 12,
        typographyMode: pdfTypographyMode,
        hybridLabelDpi: dpi >= 600 ? 600 : 300,
      });
      triggerDownload(res.blob, `${safeBase}_${pdfPageMode}.pdf`);
      const modeTag = res.mode === 'hybrid_labels' ? 'Hybrid PDF' : 'Vector PDF';
      const extra =
        res.rasterizedLabelCount > 0
          ? `, ${res.rasterizedLabelCount} rasterized Thai/LaTeX labels`
          : res.omittedNonAsciiLabelCount > 0
            ? `, ${res.omittedNonAsciiLabelCount} non-ASCII labels omitted`
            : '';
      setStatusMsg({
        kind: 'ok',
        text: `Exported ${modeTag} (${res.pageWidthMm}×${res.pageHeightMm} mm, ${res.vectorPrimitiveCount} vectors, ${res.embeddedAsciiTextCount} ASCII labels${extra})`,
      });
      return;
    }
    if (format === 'tikz') {
      triggerDownload(new Blob([tikzCode], { type: 'text/plain;charset=utf-8' }), `${safeBase}.tex`);
      setStatusMsg({ kind: 'ok', text: `Exported ${safeBase}.tex (${tikzCode.length} chars)` });
    }
  };

  const handleCopyCode = async () => {
    const payload = format === 'tikz' ? tikzCode : svgCode;
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setStatusMsg({ kind: 'ok', text: isTh ? 'คัดลอกโค้ดลง Clipboard แล้ว' : 'Copied to clipboard' });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusMsg({
        kind: 'error',
        text: isTh
          ? 'เบราว์เซอร์ไม่อนุญาต Clipboard กรุณาใช้ปุ่มดาวน์โหลด'
          : 'Clipboard permission denied; please use Download.',
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? 'ส่งออกภาพวิชาการ (Export Figure)' : 'Export Academic Figure'}
      data-testid="export-figure-modal"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isTh ? 'ส่งออกภาพวิชาการ (Export Figure)' : 'Export Academic Figure'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isTh
                ? 'สร้างจาก ExportScene เวกเตอร์บริสุทธิ์ (SVG, PNG pHYs DPI, Vector PDF, TikZ/PGFPlots XeLaTeX)'
                : 'Generated from renderer-independent vector ExportScene (SVG, PNG with pHYs DPI, Vector PDF, TikZ/XeLaTeX)'}
            </p>
          </div>
          <button
            type="button"
            data-testid="btn-close-export"
            onClick={() => setOpen(false)}
            aria-label="Close export dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format Tabs */}
        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5 bg-slate-50 dark:bg-slate-950/60">
          {(
            [
              { id: 'svg', label: 'SVG (Vector)', icon: FileImage },
              { id: 'png', label: 'PNG (High-DPI)', icon: FileImage },
              { id: 'pdf', label: 'PDF (Vector)', icon: FileText },
              { id: 'tikz', label: 'TikZ / LaTeX', icon: FileCode2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`export-tab-${tab.id}`}
                onClick={() => {
                  setFormat(tab.id);
                  setStatusMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  format === tab.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main 2-column body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-4 p-4">
          {/* Controls */}
          <div className="md:col-span-5 space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {isTh ? 'ชุดสไตล์วิชาการ (Export-only)' : 'Academic Style Preset (Export-only)'}
              </label>
              <select
                data-testid="export-style-preset"
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value as AcademicStylePresetId)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {Object.values(ACADEMIC_STYLE_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {isTh ? p.labelTh : p.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {isTh ? 'กว้าง (mm)' : 'Width (mm)'}
                </label>
                <input
                  type="number"
                  data-testid="export-width-mm"
                  min={20}
                  max={1000}
                  value={widthMm}
                  onChange={(e) => setWidthMm(Number(e.target.value) || 160)}
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {isTh ? 'สูง (mm)' : 'Height (mm)'}
                </label>
                <input
                  type="number"
                  data-testid="export-height-mm"
                  min={20}
                  max={1000}
                  value={heightMm}
                  onChange={(e) => setHeightMm(Number(e.target.value) || 120)}
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {isTh ? 'ขอบเขตภาพ' : 'Bounds'}
                </label>
                <select
                  data-testid="export-bounds-mode"
                  value={boundsMode}
                  onChange={(e) => setBoundsMode(e.target.value as 'viewport' | 'content')}
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="viewport">{isTh ? 'มุมมองปัจจุบัน' : 'Current Viewport'}</option>
                  <option value="content">{isTh ? 'พอดีกับวัตถุ' : 'Fit to Content'}</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {isTh ? 'ทศนิยม' : 'Precision'}
                </label>
                <select
                  value={precision}
                  onChange={(e) => setPrecision(Number(e.target.value))}
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {[2, 3, 4, 5].map((p) => (
                    <option key={p} value={p}>
                      {p} digits
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Format-specific options */}
            {format === 'png' && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block font-semibold">DPI Resolution</label>
                <select
                  data-testid="export-png-dpi"
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  <option value={150}>150 DPI (Draft)</option>
                  <option value={300}>300 DPI (Publication)</option>
                  <option value={600}>600 DPI (High-Res Print)</option>
                  <option value={1200}>1200 DPI (Ultra Print)</option>
                </select>
                <div data-testid="export-png-dims" className="text-[11px] font-mono-math text-slate-500">
                  Output: {pngDims.widthPx} × {pngDims.heightPx} px (pHYs metadata embedded)
                </div>
              </div>
            )}

            {format === 'pdf' && (() => {
              const nonAsciiCount = scene.texts.filter(
                (tx) => tx.contentType !== 'plain' || containsThaiCharacters(tx.text) || !/^[ -~]+$/.test(tx.text)
              ).length;
              return (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <label className="block font-semibold">{isTh ? 'ขนาดหน้ากระดาษ PDF' : 'PDF Page Size'}</label>
                  <select
                    data-testid="export-pdf-page"
                    value={pdfPageMode}
                    onChange={(e) => setPdfPageMode(e.target.value as PdfPageMode)}
                    className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                  >
                    <option value="figure">{isTh ? 'พอดีขนาดภาพ (Figure-sized)' : 'Figure-sized'}</option>
                    <option value="a4_portrait">A4 Portrait (210 × 297 mm)</option>
                    <option value="a4_landscape">A4 Landscape (297 × 210 mm)</option>
                  </select>

                  <label className="block font-semibold pt-1">
                    {isTh ? 'โหมดข้อความ/คณิตศาสตร์ PDF' : 'PDF Typography Mode'}
                  </label>
                  <select
                    data-testid="export-pdf-typography-mode"
                    value={pdfTypographyMode}
                    onChange={(e) => setPdfTypographyMode(e.target.value as PdfTypographyMode)}
                    className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                  >
                    <option value="hybrid_labels">
                      {isTh
                        ? 'Hybrid Publication PDF (เรขาคณิตเวกเตอร์ 100% + ป้ายไทย/LaTeX 300 DPI)'
                        : 'Hybrid Publication PDF (100% Vector Geometry + 300 DPI Thai/LaTeX Labels)'}
                    </option>
                    <option value="vector_ascii">
                      {isTh
                        ? 'Pure Vector PDF (เวกเตอร์ล้วน เฉพาะป้ายภาษาอังกฤษ ASCII)'
                        : 'Pure Vector PDF (Zero Raster, ASCII Labels Only)'}
                    </option>
                  </select>

                  {nonAsciiCount > 0 && pdfTypographyMode === 'vector_ascii' && (
                    <div
                      role="alert"
                      data-testid="export-pdf-warning"
                      className="flex items-start gap-1.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        {isTh
                          ? `พบป้ายภาษาไทย/LaTeX จำนวน ${nonAsciiCount} รายการ ซึ่งจะไม่แสดงในโหมด Pure Vector ASCII แนะนำให้เลือก Hybrid PDF หรือส่งออกเป็น TikZ/XeLaTeX`
                          : `${nonAsciiCount} Thai/LaTeX label(s) will be omitted in Pure Vector ASCII mode. Use Hybrid Publication PDF or TikZ/XeLaTeX for full typography.`}
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            {format === 'tikz' && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block font-semibold">TikZ / LaTeX Mode</label>
                <select
                  data-testid="export-tikz-mode"
                  value={tikzMode}
                  onChange={(e) => setTikzMode(e.target.value as TikzExportMode)}
                  className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  <option value="standalone_xelatex">Standalone XeLaTeX (Thai-compatible)</option>
                  <option value="tikzpicture">Complete tikzpicture</option>
                  <option value="fragment">TikZ Fragment only</option>
                  <option value="pgfplots">PGFPlots Graph</option>
                </select>
                <label className="block font-semibold mt-1">{isTh ? 'ฟอนต์ภาษาไทย (XeLaTeX)' : 'XeLaTeX Font Preset'}</label>
                <select
                  data-testid="export-tikz-font"
                  value={fontPreset}
                  onChange={(e) => setFontPreset(e.target.value as ThaiFontPreset)}
                  className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  <option value="sarabun">Sarabun (Open Font)</option>
                  <option value="th_sarabun_new">TH Sarabun New (User-installed)</option>
                  <option value="latin_modern">Latin Modern Roman</option>
                  <option value="euclid">Euclid (User-installed)</option>
                </select>
              </div>
            )}

            {/* Visibility checkboxes */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={showAxes} onChange={(e) => setShowAxes(e.target.checked)} />
                <span>{isTh ? 'แกนพิกัด' : 'Axes'}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} />
                <span>{isTh ? 'ตารางกริด' : 'Grid'}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={includeLabels} onChange={(e) => setIncludeLabels(e.target.checked)} />
                <span>{isTh ? 'ป้ายชื่อ / สูตร' : 'Labels'}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={includeAuxiliary} onChange={(e) => setIncludeAuxiliary(e.target.checked)} />
                <span>{isTh ? 'เส้นช่วยสร้าง' : 'Auxiliary'}</span>
              </label>
              {(format === 'svg' || format === 'png') && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer col-span-2">
                  <input
                    type="checkbox"
                    data-testid="export-transparent-bg"
                    checked={transparentBackground}
                    onChange={(e) => setTransparentBackground(e.target.checked)}
                  />
                  <span>{isTh ? 'พื้นหลังโปร่งใส (Transparent)' : 'Transparent Background'}</span>
                </label>
              )}
            </div>
          </div>

          {/* Live Authentic Preview / Generated TikZ Code */}
          <div className="md:col-span-7 flex flex-col min-h-[280px]">
            <div className="text-[11px] font-semibold text-slate-500 mb-1 flex items-center justify-between">
              <span>{format === 'tikz' ? 'Generated LaTeX / TikZ Source' : isTh ? 'ตัวอย่างผลลัพธ์จริง (Live ExportScene SVG)' : 'Live ExportScene Preview'}</span>
              <span className="font-mono-math">
                {scene.points.length} pts · {scene.linears.length + scene.circles.length + scene.polygons.length + scene.curves.length} shapes
              </span>
            </div>

            {format === 'tikz' ? (
              <textarea
                readOnly
                data-testid="export-tikz-code"
                value={tikzCode}
                className="flex-1 w-full min-h-[260px] p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-emerald-300 font-mono-math text-[11px] leading-relaxed resize-none"
              />
            ) : (
              <div
                data-testid="export-svg-preview"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 p-2 flex items-center justify-center overflow-hidden [&>svg]:w-full [&>svg]:h-full [&>svg]:max-h-[320px] [&>svg]:shadow-sm"
                dangerouslySetInnerHTML={{ __html: svgCode }}
              />
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60">
          <div className="text-xs min-h-[1rem]">
            {statusMsg && (
              <span
                data-testid="export-status-msg"
                role="alert"
                className={statusMsg.kind === 'error' ? 'text-rose-600 font-semibold' : 'text-emerald-600 font-medium'}
              >
                {statusMsg.text}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {(format === 'svg' || format === 'tikz') && (
              <button
                type="button"
                data-testid="btn-export-copy"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{format === 'tikz' ? (isTh ? 'คัดลอก LaTeX' : 'Copy LaTeX') : isTh ? 'คัดลอก SVG' : 'Copy SVG'}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="btn-export-download"
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {isTh ? 'ดาวน์โหลด' : 'Download'} .{format === 'tikz' ? 'tex' : format}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

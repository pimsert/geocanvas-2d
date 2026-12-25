import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEMO_PROJECTS } from '../examples/demos';
import {
  createEmptyDocument,
  generateObjectId,
} from '../geometry/model/document';
import {
  defaultProjectRepository,
  type ProjectSortBy,
} from '../persistence/projectRepository';
import type { GgbImportReport } from '../persistence/geogebra/importer';
import { useDeckStore } from '../stores/deckStore';
import { switchWorkspace } from '../stores/workspaceManager';
import { useDocumentStore } from '../stores/documentStore';
import { useProjectStore } from '../stores/projectStore';
import { useUIStore } from '../stores/uiStore';

interface ProjectLibraryModalProps {
  onResetViewport: () => void;
}

export function ProjectLibraryModal({ onResetViewport }: ProjectLibraryModalProps) {
  const open = useProjectStore((s) => s.libraryOpen);
  const setLibraryOpen = useProjectStore((s) => s.setLibraryOpen);
  const projects = useProjectStore((s) => s.projects);
  const activeProjectId = useProjectStore((s) => s.projectId);
  const refreshProjects = useProjectStore((s) => s.refreshProjects);
  const setActiveProjectState = useProjectStore((s) => s.setActiveProjectState);
  const saveCurrentProject = useProjectStore((s) => s.saveCurrentProject);
  const importProjectJson = useProjectStore((s) => s.importProjectJson);
  const downloadCurrentProject = useProjectStore((s) => s.downloadCurrentProject);

  const loadDocument = useDocumentStore((s) => s.loadDocument);
  const currentDoc = useDocumentStore((s) => s.document);
  const locale = useUIStore((s) => s.locale);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const setActiveTool = useUIStore((s) => s.setActiveTool);

  const [tab, setTab] = useState<'all' | 'recent' | 'templates'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<ProjectSortBy>('updatedAt');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ggbReport, setGgbReport] = useState<GgbImportReport | null>(null);
  const [ggbBusy, setGgbBusy] = useState(false);
  const importEpoch = useRef(0);
  const deckOpen = useDeckStore((s) => !!s.activeDeck);
  useEffect(() => () => { importEpoch.current++; }, []);

  const isTh = locale === 'th';

  useEffect(() => {
    if (open) {
      void refreshProjects(sortBy);
    }
  }, [open, sortBy, refreshProjects]);

  if (!open) return null;

  const filtered = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
  });
  const displayed = tab === 'recent' ? filtered.slice(0, 5) : filtered;

  const handleCreateNew = async () => {
    const title = newTitle.trim() || (isTh ? 'โครงงานใหม่' : 'New Project');
    const doc = createEmptyDocument(locale);
    doc.metadata.title = title;
    const res = await defaultProjectRepository.createProject({
      title,
      description: newDesc.trim(),
      document: doc,
    });
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.message });
      return;
    }
    loadDocument(res.data.document);
    setActiveProjectState({
      projectId: res.data.projectId,
      title: res.data.title,
      description: res.data.description,
      createdAt: res.data.createdAt,
      updatedAt: res.data.updatedAt,
      dbRevision: res.data.revision,
      saved: true,
    });
    setSelectedId(null);
    setActiveTool('select');
    onResetViewport();
    setNewTitle('');
    setNewDesc('');
    setFeedback(null);
    await refreshProjects(sortBy);
    setLibraryOpen(false);
  };

  const handleOpenProject = async (projectId: string) => {
    const res = await defaultProjectRepository.loadProject(projectId);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.message });
      return;
    }
    loadDocument(res.data.document);
    setActiveProjectState({
      projectId: res.data.projectId,
      title: res.data.title,
      description: res.data.description,
      createdAt: res.data.createdAt,
      updatedAt: res.data.updatedAt,
      dbRevision: res.data.revision,
      saved: true,
    });
    setSelectedId(null);
    setActiveTool('select');
    setFeedback(null);
    setLibraryOpen(false);
  };

  const handleOpenTemplate = async (demoId: string) => {
    const demo = DEMO_PROJECTS.find((d) => d.id === demoId);
    if (!demo) return;
    const doc = demo.build();
    doc.id = generateObjectId('doc');
    const title = isTh ? demo.titleTh : demo.titleEn;
    doc.metadata.title = title;

    const now = new Date().toISOString();
    loadDocument(doc);
    setActiveProjectState({
      projectId: generateObjectId('proj'),
      title,
      description: `Template: ${demo.id}`,
      createdAt: now,
      updatedAt: now,
      dbRevision: 0,
      saved: false,
    });
    setSelectedId(null);
    setActiveTool('select');
    onResetViewport();
    setLibraryOpen(false);
  };

  const handleRenameSubmit = async (projectId: string) => {
    if (!renameVal.trim()) return;
    const res = await defaultProjectRepository.renameProject(projectId, renameVal.trim());
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.message });
      return;
    }
    if (projectId === activeProjectId) {
      useProjectStore.getState().setProjectMeta({ title: renameVal.trim() });
    }
    setRenameId(null);
    setRenameVal('');
    await refreshProjects(sortBy);
  };

  const handleDuplicate = async (projectId: string) => {
    const res = await defaultProjectRepository.duplicateProject(projectId);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.message });
      return;
    }
    await refreshProjects(sortBy);
    setFeedback({
      kind: 'info',
      text: isTh ? `ทำสำเนา "${res.data.title}" แล้ว` : `Duplicated as "${res.data.title}"`,
    });
  };

  const handleDelete = async (projectId: string) => {
    const res = await defaultProjectRepository.deleteProject(projectId);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.message });
      return;
    }
    setConfirmDeleteId(null);
    await refreshProjects(sortBy);
  };

  const handleImportFile = async (file: File) => {
    if (/\.ggb$/i.test(file.name)) {
      const epoch = ++importEpoch.current;
      setGgbBusy(true);
      setGgbReport(null);
      setFeedback(null);
      try {
        const { MAX_GGB_BYTES } = await import('../persistence/geogebra/archive');
        if (file.size > MAX_GGB_BYTES) throw new Error('Maximum .ggb size is 10 MB');
        const { importGgb } = await import('../persistence/geogebra/importer');
        const report = importGgb(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.ggb$/i,''), locale);
        if (epoch === importEpoch.current) setGgbReport(report);
      } catch (err) {
        if (epoch === importEpoch.current) setFeedback({kind:'error', text:(isTh?'นำเข้า GeoGebra ไม่สำเร็จ: ':'GeoGebra import failed: ')+(err instanceof Error?err.message:String(err))});
      } finally {
        if (epoch === importEpoch.current) setGgbBusy(false);
      }
      return;
    }
    setGgbReport(null);
    const text = await file.text();
    const res = importProjectJson(text);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.message });
      return;
    }
    const existing = projects.find((p) => p.projectId === res.project.projectId);
    const safeProjectId = existing ? generateObjectId('proj') : res.project.projectId;
    const safeTitle = existing ? `${res.project.title} (Imported)` : res.project.title;

    loadDocument(res.project.document);
    setActiveProjectState({
      projectId: safeProjectId,
      title: safeTitle,
      description: res.project.description,
      createdAt: res.project.createdAt,
      updatedAt: new Date().toISOString(),
      dbRevision: 0,
      saved: false,
    });
    await saveCurrentProject(res.project.document);
    setSelectedId(null);
    setActiveTool('select');
    setFeedback(null);
    setLibraryOpen(false);
  };

  const confirmGgb = async () => {
    if (!ggbReport || ggbBusy) return;
    setGgbBusy(true);
    const epoch = importEpoch.current;
    try {
      // Switch safely to Geometry Studio first so any active Deck slide edits are preserved
      if (useUIStore.getState().activeWorkspace === 'deck') {
        switchWorkspace('geometry');
      }
      const current = useProjectStore.getState();
      if (current.currentRevision !== current.lastSavedRevision) {
        const saved = await saveCurrentProject(useDocumentStore.getState().document);
        if (!saved) throw new Error(isTh?'บันทึกงานปัจจุบันไม่สำเร็จ กรุณาสำรองงานก่อน':'Could not save current work. Back it up first.');
      }
      if (epoch !== importEpoch.current) return;
      const doc = ggbReport.document;
      const res = await defaultProjectRepository.createProject({
        title:doc.metadata.title,
        description:`GeoGebra import: ${ggbReport.imported}/${ggbReport.total} objects`,
        document:doc,
      });
      if (!res.ok) throw new Error(res.message);
      if (epoch !== importEpoch.current) return;
      loadDocument(res.data.document);
      setActiveProjectState({
        projectId:res.data.projectId,title:res.data.title,description:res.data.description,
        createdAt:res.data.createdAt,updatedAt:res.data.updatedAt,dbRevision:res.data.revision,saved:true,
      });
      setSelectedId(null);
      setActiveTool('select');
      setGgbReport(null);
      setFeedback(null);
      setLibraryOpen(false);
      void refreshProjects(sortBy);
    } catch (err) {
      if (epoch === importEpoch.current) setFeedback({kind:'error',text:err instanceof Error?err.message:String(err)});
    } finally {
      if (epoch === importEpoch.current) setGgbBusy(false);
    }
  };

  const confirmGgbIntoDeck = () => {
    if (!ggbReport || ggbBusy) return;
    const deckStore = useDeckStore.getState();
    if (!deckStore.activeDeck) return;
    const added = deckStore.addDocumentAsSlide(ggbReport.document, ggbReport.document.metadata.title);
    if (added) {
      switchWorkspace('deck');
      setGgbReport(null);
      setFeedback(null);
      setLibraryOpen(false);
    } else {
      setFeedback({
        kind: 'error',
        text: isTh ? 'ไม่สามารถเพิ่มสไลด์ได้ (ถึงขีดจำกัดสไลด์สูงสุด)' : 'Could not add slide (deck slide limit reached).',
      });
    }
  };

  const handleDownloadCurrent = () => {
    const { filename, content } = downloadCurrentProject(currentDoc);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? 'คลังโครงงาน ThaiGeo Studio' : 'ThaiGeo Studio Project Library'}
      data-testid="project-library-modal"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={() => setLibraryOpen(false)}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isTh ? 'คลังโครงงาน (Project Library)' : 'Project Library'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isTh
                ? 'เก็บข้อมูลในเบราว์เซอร์เครื่องนี้ (IndexedDB) — แนะนำให้ดาวน์โหลดไฟล์ .thaigeo เพื่อสำรองข้อมูล'
                : 'Stored locally in browser IndexedDB (origin-specific) — download .thaigeo files for portable backups.'}
            </p>
          </div>
          <button
            type="button"
            data-testid="btn-close-library"
            onClick={() => setLibraryOpen(false)}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Create New + Import/Export Bar */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <input
            type="text"
            data-testid="new-project-title-input"
            placeholder={isTh ? 'ชื่อโครงงานใหม่...' : 'New project title...'}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <input
            type="text"
            data-testid="new-project-desc-input"
            placeholder={isTh ? 'คำอธิบาย (ไม่บังคับ)' : 'Description (optional)'}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <button
            type="button"
            data-testid="btn-create-project"
            onClick={() => void handleCreateNew()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isTh ? 'สร้างใหม่' : 'New'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".thaigeo,.json,.ggb,application/json,application/vnd.geogebra.file"
            data-testid="library-import-input"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            data-testid="btn-library-import"
            disabled={ggbBusy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isTh ? 'นำเข้า .thaigeo / .ggb' : 'Import .thaigeo / .ggb'}</span>
          </button>
          <button
            type="button"
            data-testid="btn-library-download"
            onClick={handleDownloadCurrent}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isTh ? 'ดาวน์โหลด' : 'Download'}</span>
          </button>
        </div>

        {feedback && (
          <div
            data-testid="library-feedback"
            role="alert"
            className={`px-4 py-2 text-xs font-medium border-b ${
              feedback.kind === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {ggbReport && (
          <section data-testid="ggb-import-preview" className="px-4 py-3 border-b border-amber-300 dark:border-amber-800 text-sm bg-amber-50 dark:bg-amber-950/30">
            <h3 className="font-semibold">{isTh ? 'ตรวจสอบการนำเข้า GeoGebra' : 'Review GeoGebra import'}</h3>
            <p data-testid="ggb-import-count">{isTh ? 'นำเข้าได้' : 'Imported'} {ggbReport.imported}/{ggbReport.total} {isTh ? 'วัตถุ' : 'objects'}</p>
            <p className="text-xs">{isTh ? 'จะสร้างโครงงานใหม่ในคลัง ไม่รันสคริปต์จากไฟล์' : 'Creates a new project in your library. File scripts are never executed.'}</p>
            {(ggbReport.omitted.length > 0 || ggbReport.notes.length > 0) && (
              <div className="max-h-32 overflow-auto text-xs my-2">
                <p className="font-semibold">{isTh ? 'รายการที่ข้ามและข้อจำกัด' : 'Omissions and limitations'}</p>
                <ul className="list-disc pl-5">
                  {[...ggbReport.omitted,...ggbReport.notes].map((message,i)=><li key={i}>{message}</li>)}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2 mt-2">
              <button type="button" disabled={ggbBusy} data-testid="ggb-confirm-import" onClick={()=>void confirmGgb()} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold disabled:opacity-50 cursor-pointer">{isTh?'ยืนยันและเปิดใน Geometry Studio':'Confirm & Open in Geometry Studio'}</button>
              {deckOpen && (
                <button type="button" disabled={ggbBusy} data-testid="ggb-confirm-add-to-deck" onClick={confirmGgbIntoDeck} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold disabled:opacity-50 cursor-pointer">{isTh?'เพิ่มเป็นสไลด์ใหม่ใน Deck':'Add as Slide to Active Deck'}</button>
              )}
              <button type="button" disabled={ggbBusy} data-testid="ggb-cancel-import" onClick={()=>setGgbReport(null)} className="px-3 py-1.5 rounded-lg border border-slate-400 cursor-pointer">{isTh?'ยกเลิก':'Cancel'}</button>
            </div>
          </section>
        )}

        {/* Tabs, Search & Sort */}
        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {(['all', 'recent', 'templates'] as const).map((key) => (
              <button
                key={key}
                type="button"
                data-testid={`library-tab-${key}`}
                onClick={() => setTab(key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  tab === key
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {key === 'all'
                  ? isTh
                    ? `ทั้งหมด (${projects.length})`
                    : `All (${projects.length})`
                  : key === 'recent'
                    ? isTh
                      ? 'ล่าสุด'
                      : 'Recent'
                    : isTh
                      ? `แม่แบบ (${DEMO_PROJECTS.length})`
                      : `Templates (${DEMO_PROJECTS.length})`}
              </button>
            ))}
          </div>

          {tab !== 'templates' && (
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-testid="library-search-input"
                  placeholder={isTh ? 'ค้นหาโครงงาน...' : 'Search projects...'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-7 pr-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 w-44"
                />
              </div>
              <select
                data-testid="library-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ProjectSortBy)}
                className="px-2 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="updatedAt">{isTh ? 'แก้ไขล่าสุด' : 'Last Modified'}</option>
                <option value="createdAt">{isTh ? 'วันที่สร้าง' : 'Created Date'}</option>
                <option value="title">{isTh ? 'ชื่อโครงงาน' : 'Name'}</option>
              </select>
            </div>
          )}
        </div>

        {/* Body List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {tab === 'templates' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_PROJECTS.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  data-testid={`template-item-${demo.id}`}
                  onClick={() => void handleOpenTemplate(demo.id)}
                  className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isTh ? demo.titleTh : demo.titleEn}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {isTh ? 'เปิดเป็นโครงงานใหม่ (ไม่แก้แม่แบบเดิม)' : 'Open as new project'}
                  </div>
                </button>
              ))}
            </div>
          ) : displayed.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {isTh
                ? 'ยังไม่มีโครงงานที่บันทึกไว้ กด "สร้างใหม่" หรือ "นำเข้า .thaigeo"'
                : 'No saved projects yet. Create a new project or import a .thaigeo file.'}
            </div>
          ) : (
            displayed.map((p) => (
              <div
                key={p.projectId}
                data-testid={`project-row-${p.projectId}`}
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  p.projectId === activeProjectId
                    ? 'border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="min-w-0 flex-1">
                  {renameId === p.projectId ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        data-testid={`rename-project-input-${p.projectId}`}
                        value={renameVal}
                        onChange={(e) => setRenameVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleRenameSubmit(p.projectId);
                          if (e.key === 'Escape') setRenameId(null);
                        }}
                        className="px-2 py-1 text-xs rounded border border-indigo-400 bg-white dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        data-testid={`rename-project-save-${p.projectId}`}
                        onClick={() => void handleRenameSubmit(p.projectId)}
                        className="px-2 py-1 rounded bg-indigo-600 text-white text-[11px] cursor-pointer"
                      >
                        {isTh ? 'บันทึก' : 'Save'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {p.title}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {p.objectCount} {isTh ? 'วัตถุ' : 'obj'} · rev {p.revision}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {p.description ? `${p.description} • ` : ''}
                        {new Date(p.updatedAt).toLocaleString()}
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-testid={`open-project-${p.projectId}`}
                    onClick={() => void handleOpenProject(p.projectId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>{isTh ? 'เปิด' : 'Open'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`rename-project-${p.projectId}`}
                    onClick={() => {
                      setRenameId(p.projectId);
                      setRenameVal(p.title);
                    }}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {isTh ? 'เปลี่ยนชื่อ' : 'Rename'}
                  </button>
                  <button
                    type="button"
                    data-testid={`duplicate-project-${p.projectId}`}
                    onClick={() => void handleDuplicate(p.projectId)}
                    title={isTh ? 'ทำสำเนา' : 'Duplicate'}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteId === p.projectId ? (
                    <button
                      type="button"
                      data-testid={`confirm-delete-project-${p.projectId}`}
                      onClick={() => void handleDelete(p.projectId)}
                      className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {isTh ? 'ยืนยันลบ' : 'Confirm'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid={`delete-project-${p.projectId}`}
                      onClick={() => setConfirmDeleteId(p.projectId)}
                      title={isTh ? 'ลบโครงงาน' : 'Delete project'}
                      className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

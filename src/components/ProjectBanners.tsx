import { AlertTriangle, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { defaultProjectRepository } from '../persistence/projectRepository';
import { useDocumentStore } from '../stores/documentStore';
import { useProjectStore } from '../stores/projectStore';
import { useUIStore } from '../stores/uiStore';

export function ProjectBanners() {
  const locale = useUIStore((s) => s.locale);
  const activeWorkspace = useUIStore((s) => s.activeWorkspace);
  const recoveryDraft = useProjectStore((s) => s.recoveryDraft);
  const conflict = useProjectStore((s) => s.conflict);
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const saveError = useProjectStore((s) => s.saveError);
  const title = useProjectStore((s) => s.title);

  const setActiveProjectState = useProjectStore((s) => s.setActiveProjectState);
  const discardRecoveryDraft = useProjectStore((s) => s.discardRecoveryDraft);
  const saveCurrentProject = useProjectStore((s) => s.saveCurrentProject);
  const saveAsNewProject = useProjectStore((s) => s.saveAsNewProject);
  const downloadCurrentProject = useProjectStore((s) => s.downloadCurrentProject);
  const clearConflict = useProjectStore((s) => s.clearConflict);

  const doc = useDocumentStore((s) => s.document);
  const loadDocument = useDocumentStore((s) => s.loadDocument);

  const isTh = locale === 'th';

  // Phase A4.6: Keep Geometry Project recovery/conflict banners isolated to Geometry Studio
  // while preserving recovery data intact until the user switches back.
  if (activeWorkspace !== 'geometry') {
    return null;
  }

  const triggerDownload = () => {
    const { filename, content } = downloadCurrentProject(doc);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {recoveryDraft && (
        <div
          data-testid="recovery-banner"
          role="alert"
          className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/70 border-b border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 z-30"
        >
          <div className="flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isTh
                ? `พบฉบับร่างที่ยังไม่ได้บันทึกของ "${recoveryDraft.title}" (${Object.keys(recoveryDraft.document.objects).length} วัตถุ)`
                : `Unsaved recovery draft found for "${recoveryDraft.title}" (${Object.keys(recoveryDraft.document.objects).length} objects).`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="btn-recover-draft"
              onClick={() => {
                loadDocument(recoveryDraft.document);
                setActiveProjectState({
                  projectId: recoveryDraft.projectId,
                  title: recoveryDraft.title,
                  description: recoveryDraft.description,
                  createdAt: recoveryDraft.updatedAt,
                  updatedAt: recoveryDraft.updatedAt,
                  dbRevision: recoveryDraft.baseRevision,
                  saved: false,
                });
                void discardRecoveryDraft();
              }}
              className="px-2.5 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
            >
              {isTh ? 'กู้คืนฉบับร่าง' : 'Recover Draft'}
            </button>
            <button
              type="button"
              data-testid="btn-discard-draft"
              onClick={() => void discardRecoveryDraft()}
              className="px-2 py-0.5 rounded border border-amber-400 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900 cursor-pointer"
            >
              {isTh ? 'ละทิ้ง' : 'Discard'}
            </button>
          </div>
        </div>
      )}

      {conflict && (
        <div
          data-testid="conflict-banner"
          role="alert"
          className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/70 border-b border-rose-300 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200 z-30"
        >
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isTh
                ? `ตรวจพบการแก้ไขพร้อมกันจากแท็บอื่น (แท็บอื่นบันทึก rev ${conflict.remoteRevision} แล้ว) — กรุณาบันทึกเป็นชื่อใหม่หรือโหลดเวอร์ชันล่าสุด`
                : `Multi-tab conflict detected (another tab saved rev ${conflict.remoteRevision}). Save As a copy or reload latest to avoid data loss.`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="btn-conflict-save-as"
              onClick={() => void saveAsNewProject(doc, `${title} (Conflict Copy)`)}
              className="px-2.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer"
            >
              {isTh ? 'บันทึกเป็นสำเนาใหม่' : 'Save As Copy'}
            </button>
            <button
              type="button"
              data-testid="btn-conflict-reload"
              onClick={async () => {
                const res = await defaultProjectRepository.loadProject(conflict.projectId);
                if (res.ok) {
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
                }
                clearConflict();
              }}
              className="px-2 py-0.5 rounded border border-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900 cursor-pointer"
            >
              {isTh ? 'โหลดเวอร์ชันล่าสุด' : 'Reload Latest'}
            </button>
          </div>
        </div>
      )}

      {(saveStatus === 'failed' || saveStatus === 'unavailable') && !conflict && (
        <div
          data-testid="storage-error-banner"
          role="alert"
          className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/70 border-b border-rose-300 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200 z-30"
        >
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {saveError ||
                (isTh
                  ? 'ไม่สามารถบันทึกข้อมูลลง IndexedDB ได้ กรุณาดาวน์โหลดไฟล์ .thaigeo'
                  : 'Browser storage unavailable. Please download a .thaigeo backup.')}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {saveStatus === 'failed' && (
              <button
                type="button"
                data-testid="btn-retry-save"
                onClick={() => void saveCurrentProject(doc)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{isTh ? 'ลองใหม่' : 'Retry'}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="btn-fallback-download"
              onClick={triggerDownload}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-400 font-semibold cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>{isTh ? 'ดาวน์โหลด .thaigeo' : 'Download .thaigeo'}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  Trash2,
  Type,
  X,
  XCircle,
} from 'lucide-react';
import {
  inferDisplayLabelMode,
  normalizeLatexCaptionSource,
} from '../geometry/labels/labelEngine';
import {
  COLOR_PALETTE,
  type GeoObjectDefinition,
  type ObjectId,
} from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import {
  renderAnnotationToSafeHtml,
  validateAnnotationContent,
} from '../mathematics/latexSafety';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

const MENU_ESTIMATED_WIDTH = 256;
const MENU_ESTIMATED_HEIGHT = 310;
const VIEWPORT_MARGIN = 10;

const QUICK_MATH_SNIPPETS: Array<{ label: string; snippet: string; title: string }> = [
  { label: 'A₁', snippet: 'A_1', title: 'Subscript' },
  { label: "A'", snippet: "A'", title: 'Prime' },
  { label: 'α', snippet: '\\alpha', title: 'Alpha' },
  { label: 'θ', snippet: '\\theta', title: 'Theta' },
  { label: 'a/b', snippet: '\\frac{a}{b}', title: 'Fraction' },
  { label: 'AB̄', snippet: '\\overline{AB}', title: 'Overline' },
  { label: '√x', snippet: '\\sqrt{x}', title: 'Square root' },
  { label: 'π', snippet: '\\pi', title: 'Pi' },
];

export function supportsObjectLabel(kind: GeoObjectDefinition['kind']): boolean {
  return (
    kind !== 'text_annotation' &&
    kind !== 'numeric_slider' &&
    kind !== 'numeric_expression' &&
    kind !== 'right_angle_marker' &&
    kind !== 'equal_length_marker' &&
    kind !== 'equal_angle_marker' &&
    kind !== 'parallel_marker'
  );
}

export function isUserLockedForBulkDelete(obj: GeoObjectDefinition): boolean {
  return (
    obj.locked &&
    (obj.kind === 'free_point' ||
      obj.kind === 'point_on_object' ||
      obj.kind === 'numeric_slider')
  );
}

export function clampContextMenuPosition(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
  menuWidth = MENU_ESTIMATED_WIDTH,
  menuHeight = MENU_ESTIMATED_HEIGHT
): { left: number; top: number } {
  const maxLeft = Math.max(VIEWPORT_MARGIN, viewportWidth - menuWidth - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, viewportHeight - menuHeight - VIEWPORT_MARGIN);
  return {
    left: Math.min(Math.max(VIEWPORT_MARGIN, x), maxLeft),
    top: Math.min(Math.max(VIEWPORT_MARGIN, y), maxTop),
  };
}

export function ObjectContextMenu() {
  const contextMenu = useUIStore((s) => s.contextMenu);
  const presentationMode = useUIStore((s) => s.presentationMode);
  const locale = useUIStore((s) => s.locale);
  const selectedIds = useUIStore((s) => s.selectedIds);
  const closeContextMenu = useUIStore((s) => s.closeContextMenu);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const setSelectedIds = useUIStore((s) => s.setSelectedIds);
  const clearSelection = useUIStore((s) => s.clearSelection);
  const setInspectorOpen = useUIStore((s) => s.setInspectorOpen);
  const setPendingDeleteId = useUIStore((s) => s.setPendingDeleteId);
  const setPendingDeleteIds = useUIStore((s) => s.setPendingDeleteIds);

  const objects = useDocumentStore((s) => s.document.objects);
  const setObjectVisibility = useDocumentStore((s) => s.setObjectVisibility);
  const updatePointStyle = useDocumentStore((s) => s.updatePointStyle);
  const batchSetVisibility = useDocumentStore((s) => s.batchSetVisibility);
  const batchUpdateStyle = useDocumentStore((s) => s.batchUpdateStyle);
  const batchUpdateColor = useDocumentStore((s) => s.batchUpdateColor);
  const cloneSubgraph = useDocumentStore((s) => s.cloneSubgraph);
  const getCascadeDeleteIds = useDocumentStore((s) => s.getCascadeDeleteIds);
  const getMultiCascadeDeleteIds = useDocumentStore((s) => s.getMultiCascadeDeleteIds);
  const deleteObject = useDocumentStore((s) => s.deleteObject);
  const deleteMultipleObjects = useDocumentStore((s) => s.deleteMultipleObjects);

  const obj = contextMenu ? (objects[contextMenu.objectId] ?? null) : null;

  if (!contextMenu || !obj || presentationMode) {
    return null;
  }

  const validSelectedIds = selectedIds.filter((id) => Boolean(objects[id]));
  const isBulkMode = validSelectedIds.length > 1 && validSelectedIds.includes(contextMenu.objectId);

  if (isBulkMode) {
    const selectedObjs = validSelectedIds
      .map((id) => objects[id])
      .filter((o): o is GeoObjectDefinition => Boolean(o));
    return (
      <BulkContextMenuInner
        key={`bulk-${validSelectedIds.join(',')}-${contextMenu.x}-${contextMenu.y}`}
        selectedObjs={selectedObjs}
        x={contextMenu.x}
        y={contextMenu.y}
        locale={locale}
        onClose={closeContextMenu}
        onToggleAllVisible={(nextVisible) => {
          batchSetVisibility(validSelectedIds, nextVisible);
          closeContextMenu();
        }}
        onToggleAllLabels={(ids, nextLabelVisible) => {
          batchUpdateStyle(ids, { labelVisible: nextLabelVisible });
          closeContextMenu();
        }}
        onApplyColor={(hex) => {
          batchUpdateColor(validSelectedIds, hex);
          closeContextMenu();
        }}
        onMatchLabelColors={(ids) => {
          batchUpdateStyle(ids, { labelColorMode: 'inherit_object' });
          closeContextMenu();
        }}
        onOpenProperties={() => {
          setInspectorOpen(true);
          closeContextMenu();
        }}
        onCloneGroup={() => {
          const cloned = cloneSubgraph(validSelectedIds);
          if (cloned.length > 0) setSelectedIds(cloned);
          closeContextMenu();
        }}
        onDeleteGroup={() => {
          const deletable = selectedObjs
            .filter((o) => !isUserLockedForBulkDelete(o))
            .map((o) => o.id);
          if (deletable.length === 0) {
            closeContextMenu();
            return;
          }
          const cascadeIds = getMultiCascadeDeleteIds(deletable);
          const deletableSet = new Set(deletable);
          const hasExtraDependents = cascadeIds.some((cid) => !deletableSet.has(cid));
          if (hasExtraDependents) {
            setPendingDeleteIds(deletable);
          } else {
            deleteMultipleObjects(deletable);
            clearSelection();
          }
          closeContextMenu();
        }}
        onClearSelection={() => {
          clearSelection();
          closeContextMenu();
        }}
      />
    );
  }

  return (
    <SingleObjectContextMenuInner
      key={`${contextMenu.objectId}-${contextMenu.x}-${contextMenu.y}`}
      obj={obj}
      x={contextMenu.x}
      y={contextMenu.y}
      locale={locale}
      onClose={closeContextMenu}
      onToggleVisible={() => {
        setObjectVisibility(obj.id, !obj.visible);
        closeContextMenu();
      }}
      onToggleLabel={() => {
        updatePointStyle(obj.id, { labelVisible: !obj.style.labelVisible });
        closeContextMenu();
      }}
      onCommitLabel={(raw) => {
        const trimmed = raw.trim();
        if (!trimmed || trimmed === obj.name) {
          updatePointStyle(obj.id, {
            labelMode: 'name',
            labelCaption: '',
            labelVisible: true,
          });
          closeContextMenu();
          return { ok: true };
        }
        const inferred = inferDisplayLabelMode(trimmed);
        if (inferred.mode === 'name') {
          updatePointStyle(obj.id, {
            labelMode: 'name',
            labelCaption: '',
            labelVisible: true,
          });
          closeContextMenu();
          return { ok: true };
        }
        if (inferred.mode === 'caption_latex') {
          const norm = normalizeLatexCaptionSource(inferred.caption);
          const check = validateAnnotationContent(norm, 'latex');
          if (!check.ok) return { ok: false, error: check.message };
          updatePointStyle(obj.id, {
            labelMode: 'caption_latex',
            labelCaption: inferred.caption,
            labelVisible: true,
          });
          closeContextMenu();
          return { ok: true };
        }
        if (inferred.mode === 'caption_mixed') {
          const check = validateAnnotationContent(inferred.caption, 'mixed');
          if (!check.ok) return { ok: false, error: check.message };
          updatePointStyle(obj.id, {
            labelMode: 'caption_mixed',
            labelCaption: inferred.caption,
            labelVisible: true,
          });
          closeContextMenu();
          return { ok: true };
        }
        updatePointStyle(obj.id, {
          labelMode: 'caption_plain',
          labelCaption: inferred.caption,
          labelVisible: true,
        });
        closeContextMenu();
        return { ok: true };
      }}
      onResetLabel={() => {
        updatePointStyle(obj.id, {
          labelMode: 'name',
          labelCaption: '',
          labelVisible: true,
        });
        closeContextMenu();
      }}
      onOpenProperties={() => {
        setSelectedId(obj.id);
        setInspectorOpen(true);
        closeContextMenu();
      }}
      onDelete={() => {
        const affected = getCascadeDeleteIds(obj.id);
        if (affected.length > 1) {
          setPendingDeleteId(obj.id);
        } else {
          if (useUIStore.getState().selectedId === obj.id) {
            setSelectedId(null);
          }
          deleteObject(obj.id);
        }
        closeContextMenu();
      }}
    />
  );
}

function useDismissMenu(menuRef: React.RefObject<HTMLDivElement | null>, onClose: () => void) {
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const onWindowChange = () => onClose();

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onWindowChange);
    window.addEventListener('blur', onWindowChange);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onWindowChange);
      window.removeEventListener('blur', onWindowChange);
    };
  }, [menuRef, onClose]);
}

interface SingleObjectContextMenuInnerProps {
  obj: GeoObjectDefinition;
  x: number;
  y: number;
  locale: 'th' | 'en';
  onClose: () => void;
  onToggleVisible: () => void;
  onToggleLabel: () => void;
  onCommitLabel: (raw: string) => { ok: boolean; error?: string };
  onResetLabel: () => void;
  onOpenProperties: () => void;
  onDelete: () => void;
}

function SingleObjectContextMenuInner({
  obj,
  x,
  y,
  locale,
  onClose,
  onToggleVisible,
  onToggleLabel,
  onCommitLabel,
  onResetLabel,
  onOpenProperties,
  onDelete,
}: SingleObjectContextMenuInnerProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const labelInputRef = useRef<HTMLInputElement | null>(null);
  const isCustomLabel =
    obj.style.labelMode === 'caption_plain' ||
    obj.style.labelMode === 'caption_latex' ||
    obj.style.labelMode === 'caption_mixed';
  const initialLabelValue =
    isCustomLabel && obj.style.labelCaption ? obj.style.labelCaption : obj.name;

  const [editingLabel, setEditingLabel] = useState(false);
  const [labelDraft, setLabelDraft] = useState(initialLabelValue);
  const [labelError, setLabelError] = useState<string | null>(null);

  const isTh = locale === 'th';
  const t = MESSAGES[locale];
  const canToggleLabel = supportsObjectLabel(obj.kind);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const pos = clampContextMenuPosition(
    x,
    y,
    vw,
    vh,
    editingLabel ? 288 : 232,
    editingLabel ? 290 : 264
  );

  useDismissMenu(menuRef, onClose);

  useEffect(() => {
    if (editingLabel) {
      labelInputRef.current?.focus();
      labelInputRef.current?.select();
    }
  }, [editingLabel]);

  const insertSnippet = (snippet: string) => {
    const el = labelInputRef.current;
    const start = el?.selectionStart ?? labelDraft.length;
    const end = el?.selectionEnd ?? labelDraft.length;
    const wrapped = !labelDraft.includes('$') && !snippet.startsWith('$') ? `$${snippet}$` : snippet;
    const next = labelDraft.slice(0, start) + wrapped + labelDraft.slice(end);
    setLabelDraft(next);
    setLabelError(null);
    window.setTimeout(() => {
      labelInputRef.current?.focus();
    }, 0);
  };

  const previewResult = (() => {
    if (!editingLabel) return null;
    const trimmed = labelDraft.trim();
    if (!trimmed) return null;
    const inferred = inferDisplayLabelMode(trimmed);
    if (inferred.mode === 'caption_latex') {
      return renderAnnotationToSafeHtml(normalizeLatexCaptionSource(inferred.caption), 'latex');
    }
    if (inferred.mode === 'caption_mixed') {
      return renderAnnotationToSafeHtml(inferred.caption, 'mixed');
    }
    return renderAnnotationToSafeHtml(inferred.caption, 'plain');
  })();

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={isTh ? `เมนูบริบทของ ${obj.name}` : `Context menu for ${obj.name}`}
      data-testid="object-context-menu"
      data-object-id={obj.id}
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed z-50 ${editingLabel ? 'w-72' : 'w-56'} max-h-[calc(100vh-20px)] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 text-xs text-slate-700 dark:text-slate-200 select-none`}
    >
      {/* Header */}
      <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
            {obj.name}
          </div>
          <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
            {t.kinds[obj.kind]}
          </div>
        </div>
        {!obj.visible && (
          <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
            {isTh ? 'ซ่อนอยู่' : 'Hidden'}
          </span>
        )}
      </div>

      {editingLabel ? (
        <form
          data-testid="ctx-label-popover"
          onSubmit={(e) => {
            e.preventDefault();
            const res = onCommitLabel(labelDraft);
            if (!res.ok && res.error) {
              setLabelError(res.error);
            }
          }}
          className="px-3 py-2.5 space-y-2 select-text"
        >
          <div className="flex items-center justify-between gap-1">
            <label
              htmlFor="ctx-label-input"
              className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300"
            >
              {isTh ? 'แก้ไขป้ายชื่อ / LaTeX' : 'Edit Label / LaTeX'}
            </label>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono-math">
              Ref: {obj.name}
            </span>
          </div>

          <input
            id="ctx-label-input"
            ref={labelInputRef}
            type="text"
            value={labelDraft}
            onChange={(e) => {
              setLabelDraft(e.target.value);
              setLabelError(null);
            }}
            placeholder={isTh ? 'เช่น $A_1$, $\\frac{a}{b}$, จุด $P$' : 'e.g. $A_1$, $\\frac{a}{b}$'}
            data-testid="ctx-label-input"
            className="w-full px-2.5 py-1.5 text-xs font-mono-math rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />

          {/* Quick Math Symbols */}
          <div className="flex flex-wrap gap-1">
            {QUICK_MATH_SNIPPETS.map((item) => (
              <button
                key={item.snippet}
                type="button"
                title={item.title}
                onClick={() => insertSnippet(item.snippet)}
                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-[11px] font-mono-math text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Live KaTeX Preview */}
          {previewResult && previewResult.ok && (
            <div
              data-testid="ctx-label-preview"
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 min-h-[28px] flex items-center"
              dangerouslySetInnerHTML={{ __html: previewResult.html }}
            />
          )}

          {labelError && (
            <div
              data-testid="ctx-label-error"
              className="text-[11px] text-rose-600 dark:text-rose-400"
            >
              {labelError}
            </div>
          )}

          <div className="flex items-center justify-between gap-1.5 pt-1">
            <button
              type="button"
              data-testid="ctx-label-reset"
              onClick={onResetLabel}
              title={isTh ? 'คืนค่าป้ายชื่อเป็นชื่ออ้างอิง' : 'Reset Label to Reference Name'}
              className="px-2 py-1 rounded-md text-[11px] text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isTh ? 'คืนค่าเดิม' : 'Reset'}</span>
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setEditingLabel(false)}
                className="px-2 py-1 rounded-md text-[11px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>{isTh ? 'ยกเลิก' : 'Cancel'}</span>
              </button>
              <button
                type="submit"
                data-testid="ctx-label-confirm"
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" />
                <span>{isTh ? 'บันทึก' : 'Apply'}</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="py-1">
          <button
            type="button"
            role="menuitem"
            data-testid="ctx-toggle-visible"
            onClick={onToggleVisible}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {obj.visible ? (
              <EyeOff className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            )}
            <span>
              {obj.visible
                ? isTh
                  ? 'ซ่อนวัตถุ'
                  : 'Hide Object'
                : isTh
                  ? 'แสดงวัตถุ'
                  : 'Show Object'}
            </span>
          </button>

          {canToggleLabel && (
            <>
              <button
                type="button"
                role="menuitem"
                data-testid="ctx-toggle-label"
                onClick={onToggleLabel}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span>
                  {obj.style.labelVisible
                    ? isTh
                      ? 'ซ่อนป้ายชื่อ'
                      : 'Hide Label'
                    : isTh
                      ? 'แสดงป้ายชื่อ'
                      : 'Show Label'}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="ctx-edit-label"
                onClick={() => {
                  setLabelDraft(initialLabelValue);
                  setLabelError(null);
                  setEditingLabel(true);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <Type className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span>{isTh ? 'แก้ไขป้ายชื่อ / LaTeX' : 'Edit Label / LaTeX'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            role="menuitem"
            data-testid="ctx-properties"
            onClick={onOpenProperties}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-medium transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>{isTh ? 'คุณสมบัติวัตถุ' : 'Object Properties'}</span>
          </button>

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          <button
            type="button"
            role="menuitem"
            data-testid="ctx-delete"
            onClick={onDelete}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>{isTh ? 'ลบวัตถุ' : 'Delete Object'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

interface BulkContextMenuInnerProps {
  selectedObjs: GeoObjectDefinition[];
  x: number;
  y: number;
  locale: 'th' | 'en';
  onClose: () => void;
  onToggleAllVisible: (visible: boolean) => void;
  onToggleAllLabels: (ids: ObjectId[], labelVisible: boolean) => void;
  onApplyColor: (hex: string) => void;
  onMatchLabelColors: (ids: ObjectId[]) => void;
  onOpenProperties: () => void;
  onCloneGroup: () => void;
  onDeleteGroup: () => void;
  onClearSelection: () => void;
}

function BulkContextMenuInner({
  selectedObjs,
  x,
  y,
  locale,
  onClose,
  onToggleAllVisible,
  onToggleAllLabels,
  onApplyColor,
  onMatchLabelColors,
  onOpenProperties,
  onCloneGroup,
  onDeleteGroup,
  onClearSelection,
}: BulkContextMenuInnerProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isTh = locale === 'th';

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const pos = clampContextMenuPosition(x, y, vw, vh, 248, 340);

  useDismissMenu(menuRef, onClose);

  const allVisible = selectedObjs.every((o) => o.visible);
  const labelCapable = selectedObjs.filter((o) => supportsObjectLabel(o.kind));
  const labelCapableIds = labelCapable.map((o) => o.id);
  const allLabelsVisible = labelCapable.length > 0 && labelCapable.every((o) => o.style.labelVisible);
  const lockedCount = selectedObjs.filter((o) => isUserLockedForBulkDelete(o)).length;
  const deletableCount = selectedObjs.length - lockedCount;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={isTh ? `เมนูกลุ่ม (${selectedObjs.length} วัตถุ)` : `Bulk menu (${selectedObjs.length} objects)`}
      data-testid="object-context-menu"
      data-menu-mode="bulk"
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 w-62 max-h-[calc(100vh-20px)] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 text-xs text-slate-700 dark:text-slate-200 select-none"
    >
      {/* Header */}
      <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <span className="font-bold text-indigo-700 dark:text-indigo-300">
          {isTh
            ? `เลือกอยู่ ${selectedObjs.length} วัตถุ`
            : `${selectedObjs.length} objects selected`}
        </span>
      </div>

      <div className="py-1">
        <button
          type="button"
          role="menuitem"
          data-testid="ctx-bulk-toggle-visible"
          onClick={() => onToggleAllVisible(!allVisible)}
          className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          {allVisible ? (
            <EyeOff className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          ) : (
            <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          )}
          <span>
            {allVisible
              ? isTh
                ? 'ซ่อนทั้งหมด'
                : 'Hide All'
              : isTh
                ? 'แสดงทั้งหมด'
                : 'Show All'}
          </span>
        </button>

        {labelCapableIds.length > 0 && (
          <>
            <button
              type="button"
              role="menuitem"
              data-testid="ctx-bulk-toggle-label"
              onClick={() => onToggleAllLabels(labelCapableIds, !allLabelsVisible)}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>
                {allLabelsVisible
                  ? isTh
                    ? 'ซ่อนป้ายชื่อทั้งหมด'
                    : 'Hide All Labels'
                  : isTh
                    ? 'แสดงป้ายชื่อทั้งหมด'
                    : 'Show All Labels'}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="ctx-bulk-label-match-color"
              onClick={() => onMatchLabelColors(labelCapableIds)}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>
                {isTh ? 'ใช้สีป้ายชื่อตามสีวัตถุ' : 'Match Label Color to Object'}
              </span>
            </button>
          </>
        )}

        {/* Quick Color Swatches */}
        <div className="px-3 py-2 border-y border-slate-100 dark:border-slate-800 my-1">
          <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 mb-1.5">
            {isTh ? 'เปลี่ยนสีทั้งหมด' : 'Change Color'}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {COLOR_PALETTE.map((hex) => (
              <button
                key={hex}
                type="button"
                data-testid={`ctx-bulk-color-${hex}`}
                title={hex}
                aria-label={hex}
                onClick={() => onApplyColor(hex)}
                className="w-5 h-5 rounded-full border border-white dark:border-slate-800 shadow-xs hover:scale-110 transition cursor-pointer"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          role="menuitem"
          data-testid="ctx-bulk-properties"
          onClick={onOpenProperties}
          className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-medium transition cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>{isTh ? 'คุณสมบัติของวัตถุที่เลือก' : 'Selected Properties'}</span>
        </button>

        <button
          type="button"
          role="menuitem"
          data-testid="ctx-bulk-clone"
          onClick={onCloneGroup}
          className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          <span>{isTh ? 'ทำสำเนากลุ่ม' : 'Duplicate Selection'}</span>
        </button>

        <button
          type="button"
          role="menuitem"
          data-testid="ctx-bulk-clear"
          onClick={onClearSelection}
          className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          <XCircle className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          <span>{isTh ? 'ยกเลิกการเลือก' : 'Clear Selection'}</span>
        </button>

        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

        <button
          type="button"
          role="menuitem"
          data-testid="ctx-bulk-delete"
          disabled={deletableCount === 0}
          onClick={onDeleteGroup}
          className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isTh ? 'ลบกลุ่ม' : 'Delete Selection'}
            {lockedCount > 0 ? ` (${deletableCount}/${selectedObjs.length})` : ''}
          </span>
        </button>
      </div>
    </div>
  );
}

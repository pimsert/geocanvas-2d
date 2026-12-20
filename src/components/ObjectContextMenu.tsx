import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Pencil,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { GeoObjectDefinition } from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

const MENU_ESTIMATED_WIDTH = 232;
const MENU_ESTIMATED_HEIGHT = 264;
const VIEWPORT_MARGIN = 10;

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
  const closeContextMenu = useUIStore((s) => s.closeContextMenu);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const setInspectorOpen = useUIStore((s) => s.setInspectorOpen);
  const setPendingDeleteId = useUIStore((s) => s.setPendingDeleteId);

  const objects = useDocumentStore((s) => s.document.objects);
  const setObjectVisibility = useDocumentStore((s) => s.setObjectVisibility);
  const updatePointStyle = useDocumentStore((s) => s.updatePointStyle);
  const renameObject = useDocumentStore((s) => s.renameObject);
  const getCascadeDeleteIds = useDocumentStore((s) => s.getCascadeDeleteIds);
  const deleteObject = useDocumentStore((s) => s.deleteObject);

  const obj = contextMenu ? (objects[contextMenu.objectId] ?? null) : null;

  if (!contextMenu || !obj || presentationMode) {
    return null;
  }

  return (
    <ObjectContextMenuInner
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
      onRename={(nextName) => {
        const trimmed = nextName.trim();
        if (trimmed && trimmed !== obj.name) {
          renameObject(obj.id, trimmed);
        }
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

interface ObjectContextMenuInnerProps {
  obj: GeoObjectDefinition;
  x: number;
  y: number;
  locale: 'th' | 'en';
  onClose: () => void;
  onToggleVisible: () => void;
  onToggleLabel: () => void;
  onRename: (nextName: string) => void;
  onOpenProperties: () => void;
  onDelete: () => void;
}

function ObjectContextMenuInner({
  obj,
  x,
  y,
  locale,
  onClose,
  onToggleVisible,
  onToggleLabel,
  onRename,
  onOpenProperties,
  onDelete,
}: ObjectContextMenuInnerProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(obj.name);

  const isTh = locale === 'th';
  const t = MESSAGES[locale];
  const canToggleLabel = supportsObjectLabel(obj.kind);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const pos = clampContextMenuPosition(x, y, vw, vh);

  useEffect(() => {
    if (renaming) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renaming]);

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
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={isTh ? `เมนูบริบทของ ${obj.name}` : `Context menu for ${obj.name}`}
      data-testid="object-context-menu"
      data-object-id={obj.id}
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 w-56 max-h-[calc(100vh-20px)] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 text-xs text-slate-700 dark:text-slate-200 select-none"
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

      {renaming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRename(renameDraft);
          }}
          className="px-2.5 py-2 space-y-2"
        >
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {isTh ? 'เปลี่ยนชื่อวัตถุ' : 'Rename Object'}
          </label>
          <input
            ref={renameInputRef}
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            data-testid="ctx-rename-input"
            className="w-full px-2 py-1 text-xs rounded-md border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setRenaming(false)}
              className="px-2 py-1 rounded-md text-[11px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>{isTh ? 'ยกเลิก' : 'Cancel'}</span>
            </button>
            <button
              type="submit"
              data-testid="ctx-rename-confirm"
              className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3 h-3" />
              <span>{isTh ? 'บันทึก' : 'Save'}</span>
            </button>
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
          )}

          <button
            type="button"
            role="menuitem"
            data-testid="ctx-rename"
            onClick={() => {
              setRenameDraft(obj.name);
              setRenaming(true);
            }}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>{isTh ? 'เปลี่ยนชื่อ' : 'Rename'}</span>
          </button>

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

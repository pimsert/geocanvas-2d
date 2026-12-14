import { useEffect, useMemo, useRef, useState } from 'react';
import {
  resolveEffectiveLabelOffset,
  resolveObjectAnchor,
  resolveObjectLabelContent,
} from '../geometry/labels/labelEngine';
import type { BoundingBox, ObjectId } from '../geometry/model/document';
import { renderAnnotationToSafeHtml } from '../mathematics/latexSafety';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

interface DragLabelState {
  id: ObjectId;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  origOffsetX: number;
  origOffsetY: number;
  curOffsetX: number;
  curOffsetY: number;
}

interface DraggableLabelsOverlayProps {
  boardWidth: number;
  boardHeight: number;
  bbox: BoundingBox;
}

/**
 * Interactive anchored label layer rendered over the JSXGraph board (Phase A4.1B & A4.2).
 * - Supports direct mouse & touch dragging of object labels without moving parent geometry or panning.
 * - Supports keyboard arrow repositioning (Shift+Arrow for 10px steps) and Escape cancellation.
 * - Commits a single atomic Undo/Redo transaction per completed drag.
 * - Renders safe KaTeX LaTeX & mixed Thai/English/LaTeX captions cleanly.
 */
export function DraggableLabelsOverlay({
  boardWidth,
  boardHeight,
  bbox,
}: DraggableLabelsOverlayProps) {
  const objects = useDocumentStore((s) => s.document.objects);
  const order = useDocumentStore((s) => s.document.constructionOrder);
  const updatePointStyle = useDocumentStore((s) => s.updatePointStyle);
  const evaluations = useRuntimeStore((s) => s.evaluations);
  const transientCoords = useRuntimeStore((s) => s.transientCoords);
  const selectedId = useUIStore((s) => s.selectedId);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const theme = useUIStore((s) => s.theme);
  const playbackVisibleIds = useUIStore((s) => s.playbackVisibleIds);
  const presentationMode = useUIStore((s) => s.presentationMode);
  const hideAuxiliaryInPresentation = useUIStore((s) => s.hideAuxiliaryInPresentation);

  const [drag, setDrag] = useState<DragLabelState | null>(null);
  const dragRef = useRef<DragLabelState | null>(null);
  useEffect(() => {
    dragRef.current = drag;
  }, [drag]);

  // Escape cancels an active label drag cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragRef.current) {
        e.preventDefault();
        setDrag(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [xMin, yMax, xMax, yMin] = bbox;
  const spanX = Math.max(1e-9, xMax - xMin);
  const spanY = Math.max(1e-9, yMax - yMin);

  const items = useMemo(() => {
    if (boardWidth <= 0 || boardHeight <= 0) return [];
    const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
    const list: Array<{
      id: ObjectId;
      name: string;
      anchorScreenX: number;
      anchorScreenY: number;
      offsetX: number;
      offsetY: number;
      html: string;
      fontSize: number;
      color: string;
      locked: boolean;
      isSelected: boolean;
    }> = [];

    for (const id of order) {
      const def = objects[id];
      if (!def || !def.visible || !def.style.labelVisible) continue;
      if (def.kind === 'text_annotation' || def.kind === 'numeric_slider' || def.kind === 'numeric_expression') {
        continue;
      }
      if (presentationMode && hideAuxiliaryInPresentation && def.auxiliary) continue;
      if (playbackVisibleIds !== null && !playbackVisibleIds.has(id)) continue;

      const ev = evaluations[id];
      const livePt = transientCoords[id];
      const anchorWorld = livePt
        ? ([livePt[0], livePt[1]] as const)
        : resolveObjectAnchor(def, ev, bbox);
      if (!anchorWorld) continue;

      const anchorScreenX = ((anchorWorld[0] - xMin) / spanX) * boardWidth;
      const anchorScreenY = ((yMax - anchorWorld[1]) / spanY) * boardHeight;
      if (
        anchorScreenX < -80 ||
        anchorScreenX > boardWidth + 80 ||
        anchorScreenY < -80 ||
        anchorScreenY > boardHeight + 80
      ) {
        continue;
      }

      const content = resolveObjectLabelContent(def, ev);
      const rendered = renderAnnotationToSafeHtml(content.text, content.contentType);
      const html = rendered.ok ? rendered.html : def.name;

      const [ox, oy] = resolveEffectiveLabelOffset({
        def,
        anchorWorld,
        objects,
        evals: evaluations,
        bbox,
        boardWidthPx: boardWidth,
        boardHeightPx: boardHeight,
        placedBoxes,
      });

      const estW = Math.min(200, Math.max(24, content.text.length * 8 + 12));
      const estH = def.style.fontSize + 10;
      placedBoxes.push({
        x: anchorScreenX + ox - estW / 2,
        y: anchorScreenY - oy - estH / 2,
        w: estW,
        h: estH,
      });

      list.push({
        id,
        name: def.name,
        anchorScreenX,
        anchorScreenY,
        offsetX: ox,
        offsetY: oy,
        html,
        fontSize: def.style.fontSize,
        color:
          def.style.labelColor ??
          (theme === 'dark' ? '#f8fafc' : '#0f172a'),
        locked: Boolean(def.style.labelLocked),
        isSelected: id === selectedId,
      });
    }
    return list;
  }, [
    order,
    objects,
    evaluations,
    transientCoords,
    bbox,
    xMin,
    yMax,
    spanX,
    spanY,
    boardWidth,
    boardHeight,
    theme,
    selectedId,
    playbackVisibleIds,
    presentationMode,
    hideAuxiliaryInPresentation,
  ]);

  if (boardWidth <= 0 || boardHeight <= 0) return null;

  return (
    <div
      data-testid="draggable-labels-overlay"
      className="absolute inset-0 pointer-events-none overflow-hidden z-10 select-none"
    >
      {items.map((item) => {
        const isDragging = drag?.id === item.id;
        const ox = isDragging ? drag.curOffsetX : item.offsetX;
        const oy = isDragging ? drag.curOffsetY : item.offsetY;
        const left = item.anchorScreenX + ox;
        const top = item.anchorScreenY - oy;

        return (
          <div
            key={item.id}
            role="button"
            tabIndex={0}
            aria-label={`Label ${item.name}`}
            data-testid={`object-label-${item.id}`}
            data-label-offset-x={Math.round(ox)}
            data-label-offset-y={Math.round(oy)}
            style={{
              left: `${left}px`,
              top: `${top}px`,
              fontSize: `${item.fontSize}px`,
              color: item.color,
              transform: 'translate(-20%, -50%)',
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              setSelectedId(item.id);
              if (item.locked) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag({
                id: item.id,
                pointerId: e.pointerId,
                startClientX: e.clientX,
                startClientY: e.clientY,
                origOffsetX: item.offsetX,
                origOffsetY: item.offsetY,
                curOffsetX: item.offsetX,
                curOffsetY: item.offsetY,
              });
            }}
            onPointerMove={(e) => {
              if (!drag || drag.id !== item.id || drag.pointerId !== e.pointerId) return;
              e.stopPropagation();
              const dx = e.clientX - drag.startClientX;
              const dy = drag.startClientY - e.clientY; // +Y up
              const nextX = Math.max(-400, Math.min(400, Math.round(drag.origOffsetX + dx)));
              const nextY = Math.max(-400, Math.min(400, Math.round(drag.origOffsetY + dy)));
              setDrag({ ...drag, curOffsetX: nextX, curOffsetY: nextY });
            }}
            onPointerUp={(e) => {
              if (!drag || drag.id !== item.id || drag.pointerId !== e.pointerId) return;
              e.stopPropagation();
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              const moved =
                Math.abs(drag.curOffsetX - drag.origOffsetX) >= 1 ||
                Math.abs(drag.curOffsetY - drag.origOffsetY) >= 1;
              const finalX = drag.curOffsetX;
              const finalY = drag.curOffsetY;
              setDrag(null);
              if (moved) {
                updatePointStyle(item.id, {
                  labelPlacementMode: 'manual',
                  labelOffsetX: finalX,
                  labelOffsetY: finalY,
                });
              }
            }}
            onPointerCancel={() => {
              if (drag?.id === item.id) setDrag(null);
            }}
            onKeyDown={(e) => {
              if (item.locked) return;
              const step = e.shiftKey ? 10 : 2;
              if (
                e.key === 'ArrowLeft' ||
                e.key === 'ArrowRight' ||
                e.key === 'ArrowUp' ||
                e.key === 'ArrowDown'
              ) {
                e.preventDefault();
                e.stopPropagation();
                const nx =
                  item.offsetX + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0);
                const ny =
                  item.offsetY + (e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0);
                updatePointStyle(item.id, {
                  labelPlacementMode: 'manual',
                  labelOffsetX: Math.max(-400, Math.min(400, nx)),
                  labelOffsetY: Math.max(-400, Math.min(400, ny)),
                });
              }
            }}
            className={`absolute pointer-events-auto px-1 py-0.5 rounded whitespace-nowrap leading-tight transition-shadow ${
              item.locked ? 'cursor-default' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
            } ${
              item.isSelected
                ? 'ring-1 ring-amber-400/90 bg-white/80 dark:bg-slate-900/80 shadow-xs'
                : 'hover:bg-white/65 dark:hover:bg-slate-900/65'
            }`}
            dangerouslySetInnerHTML={{ __html: item.html }}
          />
        );
      })}
    </div>
  );
}

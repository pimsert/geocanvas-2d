import { useEffect, useMemo, useRef, useState } from 'react';
import {
  resolveEffectiveLabelOffset,
  resolveLeaderLineGeometry,
  resolveObjectAnchor,
  resolveObjectLabelColor,
  resolveObjectLabelContent,
  type LeaderLineGeometry,
} from '../geometry/labels/labelEngine';
import type { BoundingBox, GeoObjectDefinition, ObjectId } from '../geometry/model/document';
import type { EvaluatedObject } from '../geometry/evaluation/evaluator';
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
  const selectedIds = useUIStore((s) => s.selectedIds);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const theme = useUIStore((s) => s.theme);
  const playbackVisibleIds = useUIStore((s) => s.playbackVisibleIds);
  const presentationMode = useUIStore((s) => s.presentationMode);
  const hideAuxiliaryInPresentation = useUIStore((s) => s.hideAuxiliaryInPresentation);

  const [drag, setDrag] = useState<DragLabelState | null>(null);
  const dragRef = useRef<DragLabelState | null>(null);
  const labelNodesRef = useRef<Record<string, HTMLDivElement | null>>({});
  const [labelDims, setLabelDims] = useState<Record<string, { w: number; h: number }>>({});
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
      def: GeoObjectDefinition;
      ev: EvaluatedObject | undefined;
      anchorScreenX: number;
      anchorScreenY: number;
      offsetX: number;
      offsetY: number;
      html: string;
      estW: number;
      estH: number;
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
      if (content.hidden) continue;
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

      const measured = labelDims[id];
      const estW = measured?.w ?? Math.min(200, Math.max(24, content.text.length * 8 + 12));
      const estH = measured?.h ?? (def.style.fontSize + 10);
      placedBoxes.push({
        x: anchorScreenX + ox - estW * 0.2,
        y: anchorScreenY - oy - estH * 0.5,
        w: estW,
        h: estH,
      });

      list.push({
        id,
        name: def.name,
        def,
        ev,
        anchorScreenX,
        anchorScreenY,
        offsetX: ox,
        offsetY: oy,
        html,
        estW,
        estH,
        fontSize: def.style.fontSize,
        color: resolveObjectLabelColor(def, { theme, evaluation: ev }),
        locked: Boolean(def.style.labelLocked),
        isSelected: selectedIds.includes(id) || id === selectedId,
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
    selectedIds,
    playbackVisibleIds,
    presentationMode,
    hideAuxiliaryInPresentation,
    labelDims,
  ]);

  // Measure actual rendered KaTeX / Thai label DOM dimensions after paint so leader lines
  // terminate accurately at real fraction/multiline bounding-box edges.
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setLabelDims((prevDims) => {
        let changed = false;
        const next: Record<string, { w: number; h: number }> = { ...prevDims };
        for (const item of items) {
          const el = labelNodesRef.current[item.id];
          if (!el) continue;
          const w = el.offsetWidth;
          const h = el.offsetHeight;
          if (w > 0 && h > 0) {
            const prev = prevDims[item.id];
            if (!prev || Math.abs(prev.w - w) >= 2 || Math.abs(prev.h - h) >= 2) {
              next[item.id] = { w, h };
              changed = true;
            }
          }
        }
        return changed ? next : prevDims;
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [items]);

  if (boardWidth <= 0 || boardHeight <= 0) return null;

  const leaders: Array<{ id: ObjectId; geo: LeaderLineGeometry }> = [];
  for (const item of items) {
    const isDragging = drag?.id === item.id;
    const ox = isDragging ? drag.curOffsetX : item.offsetX;
    const oy = isDragging ? drag.curOffsetY : item.offsetY;
    const left = item.anchorScreenX + ox - item.estW * 0.2;
    const top = item.anchorScreenY - oy - item.estH * 0.5;
    const geo = resolveLeaderLineGeometry({
      def: item.def,
      ev: item.ev,
      anchorX: item.anchorScreenX,
      anchorY: item.anchorScreenY,
      labelBox: { left, top, width: item.estW, height: item.estH },
      labelColor: item.color,
    });
    if (geo) leaders.push({ id: item.id, geo });
  }

  return (
    <div
      data-testid="draggable-labels-overlay"
      className="absolute inset-0 pointer-events-none overflow-hidden z-10 select-none"
    >
      {leaders.length > 0 && (
        <svg
          data-testid="label-leader-lines-layer"
          className="absolute inset-0 w-full h-full pointer-events-none"
          width={boardWidth}
          height={boardHeight}
          viewBox={`0 0 ${boardWidth} ${boardHeight}`}
          aria-hidden="true"
        >
          {leaders.map(({ id, geo }) => {
            const dash =
              geo.style === 'dotted' ? '2,3' : geo.style === 'dashed' ? '5,3.5' : undefined;
            return (
              <line
                key={`leader-${id}`}
                data-testid={`label-leader-${id}`}
                x1={geo.x1.toFixed(1)}
                y1={geo.y1.toFixed(1)}
                x2={geo.x2.toFixed(1)}
                y2={geo.y2.toFixed(1)}
                stroke={geo.color}
                strokeWidth={geo.width}
                strokeOpacity={geo.opacity}
                strokeDasharray={dash}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      )}
      {items.map((item) => {
        const isDragging = drag?.id === item.id;
        const ox = isDragging ? drag.curOffsetX : item.offsetX;
        const oy = isDragging ? drag.curOffsetY : item.offsetY;
        const left = item.anchorScreenX + ox;
        const top = item.anchorScreenY - oy;

        return (
          <div
            key={item.id}
            ref={(el) => {
              labelNodesRef.current[item.id] = el;
            }}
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

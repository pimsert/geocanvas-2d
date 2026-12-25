import type { GeometryCommand } from '../commands/commandSystem';
import type { GeometryDocument, ObjectId } from '../geometry/model/document';
import { useDeckStore } from './deckStore';
import { useDocumentStore } from './documentStore';
import { useProjectStore } from './projectStore';
import { useRuntimeStore } from './runtimeStore';
import { useUIStore, type WorkspaceMode } from './uiStore';

export interface GeometryWorkspaceSnapshot {
  document: GeometryDocument;
  undoStack: GeometryCommand[];
  redoStack: GeometryCommand[];
  projectId: string;
  title: string;
  createdAt: string;
  currentRevision: number;
  lastSavedRevision: number;
  dbRevision: number;
  selectedId: ObjectId | null;
  selectedIds: ObjectId[];
}

let savedGeometrySnapshot: GeometryWorkspaceSnapshot | null = null;

export function getSavedGeometrySnapshot(): GeometryWorkspaceSnapshot | null {
  return savedGeometrySnapshot;
}

export function clearSavedGeometrySnapshot(): void {
  savedGeometrySnapshot = null;
}

function resetTransientRuntime(): void {
  const rt = useRuntimeStore.getState();
  rt.setPreview(null);
  for (const tid of Object.keys(rt.transientCoords)) {
    rt.clearTransientCoord(tid);
  }
}

/**
 * Switch cleanly between Geometry Studio and Lesson Deck Studio without losing
 * unsaved geometry edits, undo/redo history, active project metadata, or active deck slides.
 */
export function switchWorkspace(target: WorkspaceMode): void {
  const ui = useUIStore.getState();
  if (ui.activeWorkspace === target) return;

  resetTransientRuntime();

  if (target === 'deck') {
    // Snapshot Geometry Studio state before entering Lesson Deck Studio
    const docState = useDocumentStore.getState();
    const projState = useProjectStore.getState();
    savedGeometrySnapshot = {
      document: structuredClone(docState.document),
      undoStack: [...docState.undoStack],
      redoStack: [...docState.redoStack],
      projectId: projState.projectId,
      title: projState.title,
      createdAt: projState.createdAt,
      currentRevision: projState.currentRevision,
      lastSavedRevision: projState.lastSavedRevision,
      dbRevision: projState.dbRevision,
      selectedId: ui.selectedId,
      selectedIds: [...ui.selectedIds],
    };

    ui.setActiveWorkspace('deck');
    ui.clearSelection();
    ui.setActiveTool('select');

    const deckState = useDeckStore.getState();
    if (deckState.activeDeck) {
      deckState.setRailOpen(true);
      const slide = deckState.activeDeck.slides[deckState.activeSlideIndex] ?? deckState.activeDeck.slides[0];
      if (slide) {
        useDocumentStore.getState().loadDocument(structuredClone(slide.document));
      }
    }
    return;
  }

  // Switching back to Geometry Studio
  const deckState = useDeckStore.getState();
  if (deckState.activeDeck) {
    // Preserve any edits made on the current deck slide before leaving Deck Studio
    deckState.syncCurrentSlideFromBoard();
  }

  ui.setActiveWorkspace('geometry');
  ui.setPresentationMode(false);
  ui.setActiveTool('select');

  if (savedGeometrySnapshot) {
    const snap = savedGeometrySnapshot;
    savedGeometrySnapshot = null;
    useDocumentStore.setState({
      document: structuredClone(snap.document),
      undoStack: [...snap.undoStack],
      redoStack: [...snap.redoStack],
    });
    useProjectStore.setState({
      projectId: snap.projectId,
      title: snap.title,
      createdAt: snap.createdAt,
      currentRevision: snap.currentRevision,
      lastSavedRevision: snap.lastSavedRevision,
      dbRevision: snap.dbRevision,
    });
    ui.setSelectedIds(snap.selectedIds);
    ui.setSelectedId(snap.selectedId);
  }
}

/**
 * Add the current Geometry Studio figure as a new slide in the active Lesson Deck
 * (or create a new Lesson Deck containing it), without overwriting the original project.
 */
export async function addCurrentGeometryToDeck(titleOverride?: string): Promise<boolean> {
  const ui = useUIStore.getState();
  const doc =
    ui.activeWorkspace === 'deck' && savedGeometrySnapshot
      ? structuredClone(savedGeometrySnapshot.document)
      : structuredClone(useDocumentStore.getState().document);
  const title =
    titleOverride?.trim() ||
    (ui.activeWorkspace === 'deck' && savedGeometrySnapshot
      ? savedGeometrySnapshot.title
      : useProjectStore.getState().title);

  const deckStore = useDeckStore.getState();
  if (deckStore.activeDeck) {
    // Temporarily ensure the slide gets the geometry studio doc without clobbering active slide
    const added = deckStore.addDocumentAsSlide(doc, title);
    return added;
  }

  const locale = ui.locale;
  const created = await deckStore.createDeckWithSlides(title || (locale === 'th' ? 'ชุดสื่อการสอนใหม่' : 'Lesson Deck'), [
    { title: locale === 'th' ? 'สไลด์ 1' : 'Slide 1', document: doc },
  ]);
  if (created) {
    if (ui.activeWorkspace !== 'deck') {
      switchWorkspace('deck');
    }
    return true;
  }
  return false;
}

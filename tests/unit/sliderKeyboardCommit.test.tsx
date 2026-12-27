import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ObjectExplorer } from '../../src/components/ObjectExplorer';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useProjectStore } from '../../src/stores/projectStore';
import { useRuntimeStore } from '../../src/stores/runtimeStore';
import { useUIStore } from '../../src/stores/uiStore';
import {
  requestExampleLaunch,
  resetExampleLauncherForTests,
} from '../../src/stores/exampleLauncher';

function loadCleanDemo(demoId: string): void {
  resetExampleLauncherForTests();
  const demo = DEMO_PROJECTS.find((d) => d.id === demoId);
  if (!demo) throw new Error(`Demo not found: ${demoId}`);
  const doc = demo.build();
  useDocumentStore.setState({
    document: doc,
    undoStack: [],
    redoStack: [],
  });
  useProjectStore.setState({
    projectId: `proj_${demoId}`,
    title: demo.titleEn,
    description: '',
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z',
    currentRevision: 0,
    lastSavedRevision: 0,
    dbRevision: 0,
    saveStatus: 'saved',
    saveError: null,
    lastSavedAt: null,
    conflict: null,
  });
  useRuntimeStore.getState().resetRuntime();
  useUIStore.setState({
    activeWorkspace: 'geometry',
    presentationMode: false,
    locale: 'en',
    autosaveSuspended: false,
    pendingGuardAction: null,
  });
}

describe('Phase A8.3b R-B01 — Keyboard Slider Commit Integrity', () => {
  beforeEach(() => {
    loadCleanDemo('demo-v13-parameter-constructions');
  });

  it('commits keyboard slider adjustments immediately without blur, survives setDragging(null), avoids duplicate history, and triggers Unsaved Changes Guard', () => {
    render(<ObjectExplorer />);
    const alphaInput = screen.getByTestId('slider-input-sl_alpha') as HTMLInputElement;

    // 1. Pointer drag 90 -> 210 commits as a single transaction
    fireEvent.pointerDown(alphaInput);
    fireEvent.change(alphaInput, { target: { value: '150' } });
    fireEvent.change(alphaInput, { target: { value: '210' } });
    expect(useDocumentStore.getState().undoStack).toHaveLength(0);
    fireEvent.pointerUp(alphaInput, { target: { value: '210' } });
    expect(useDocumentStore.getState().undoStack).toHaveLength(1);
    const afterPointer = useDocumentStore.getState().document.objects['sl_alpha'];
    expect(afterPointer?.kind === 'numeric_slider' && afterPointer.value).toBe(210);

    // 2. Keyboard change 210 -> 225 (no pointerdown) commits immediately without blur
    fireEvent.change(alphaInput, { target: { value: '225' } });
    expect(useDocumentStore.getState().undoStack).toHaveLength(2);
    const afterKey = useDocumentStore.getState().document.objects['sl_alpha'];
    expect(afterKey?.kind === 'numeric_slider' && afterKey.value).toBe(225);
    expect(useProjectStore.getState().saveStatus).toBe('unsaved');

    // 3. Unrelated canvas drag completion (setDragging(null) wipes transientOverrides) must NOT revert 225
    useRuntimeStore.getState().setDragging(null);
    const afterCanvasDrag = useDocumentStore.getState().document.objects['sl_alpha'];
    expect(afterCanvasDrag?.kind === 'numeric_slider' && afterCanvasDrag.value).toBe(225);

    // 4. Subsequent blur must NOT create a duplicate history entry
    fireEvent.blur(alphaInput, { target: { value: '225' } });
    expect(useDocumentStore.getState().undoStack).toHaveLength(2);

    // 5. Undo reverts 225 -> 210; Redo restores 210 -> 225
    useDocumentStore.getState().undo();
    const afterUndo = useDocumentStore.getState().document.objects['sl_alpha'];
    expect(afterUndo?.kind === 'numeric_slider' && afterUndo.value).toBe(210);
    useDocumentStore.getState().redo();
    const afterRedo = useDocumentStore.getState().document.objects['sl_alpha'];
    expect(afterRedo?.kind === 'numeric_slider' && afterRedo.value).toBe(225);
  });

  it('marks a clean Demo #16 example dirty on keyboard adjustment so Unsaved Changes Guard cannot be bypassed', () => {
    loadCleanDemo('demo-p4-transform-lab');
    render(<ObjectExplorer />);

    const thetaInput = screen.getByTestId('slider-input-sTheta') as HTMLInputElement;
    expect(useProjectStore.getState().saveStatus).toBe('saved');

    // Keyboard change 45 -> 50 (no blur)
    fireEvent.change(thetaInput, { target: { value: '50' } });
    expect(useProjectStore.getState().saveStatus).toBe('unsaved');
    expect(useDocumentStore.getState().undoStack).toHaveLength(1);

    // Safe example launch MUST open the Unsaved Changes Guard
    const launchRes = requestExampleLaunch('demo-euler-line', { source: 'header' });
    expect(launchRes.status).toBe('guard_opened');
    expect(useUIStore.getState().pendingGuardAction).not.toBeNull();
  });

  it('does not commit changes on a locked slider or create empty history transactions on same-value change', () => {
    const doc = useDocumentStore.getState().document;
    const alpha = doc.objects['sl_alpha']!;
    useDocumentStore.setState({
      document: {
        ...doc,
        objects: {
          ...doc.objects,
          sl_alpha: { ...alpha, locked: true },
        },
      },
    });

    render(<ObjectExplorer />);
    const alphaInput = screen.getByTestId('slider-input-sl_alpha') as HTMLInputElement;
    expect(alphaInput.disabled).toBe(true);
    fireEvent.change(alphaInput, { target: { value: '120' } });
    expect(useDocumentStore.getState().undoStack).toHaveLength(0);
    const stillLocked = useDocumentStore.getState().document.objects['sl_alpha'];
    expect(stillLocked?.kind === 'numeric_slider' && stillLocked.value).toBe(90);
  });
});

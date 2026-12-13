import { StrictMode } from 'react';
import { render, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../src/app/App';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useRuntimeStore } from '../../src/stores/runtimeStore';
import { useUIStore } from '../../src/stores/uiStore';

describe('App & JSXGraph Board Lifecycle under React StrictMode', () => {
  beforeEach(() => {
    useDocumentStore.getState().resetDocument('th');
    useRuntimeStore.getState().resetRuntime();
    useUIStore.setState({
      activeTool: 'select',
      selectedId: null,
      theme: 'light',
      locale: 'th',
      explorerOpen: true,
      inspectorOpen: true,
    });
  });

  it('mounts cleanly under StrictMode without duplicating SVG boards and disposes on unmount', () => {
    const { container, unmount } = render(
      <StrictMode>
        <App />
      </StrictMode>
    );

    const boardEl = container.querySelector('#thaigeo-board-canvas');
    expect(boardEl).not.toBeNull();

    // Must have at most 1 SVG root (no duplicate JSXGraph instances after StrictMode double-mount)
    const svgs = boardEl!.querySelectorAll('svg');
    expect(svgs.length).toBeLessThanOrEqual(1);
    expect(useRuntimeStore.getState().boardReady).toBe(true);

    unmount();
    expect(useRuntimeStore.getState().boardReady).toBe(false);
  });

  it('toggles theme, language, grid, and axes without recreating or leaking board instances', () => {
    const { getByTestId, container } = render(
      <StrictMode>
        <App />
      </StrictMode>
    );

    const boardEl = container.querySelector('#thaigeo-board-canvas')!;
    const initialSvg = boardEl.querySelector('svg');

    // Toggle theme
    fireEvent.click(getByTestId('btn-toggle-theme'));
    expect(useUIStore.getState().theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Toggle locale
    fireEvent.click(getByTestId('btn-toggle-locale'));
    expect(useUIStore.getState().locale).toBe('en');
    expect(document.documentElement.lang).toBe('en');

    // Toggle axes and grid
    fireEvent.click(getByTestId('btn-toggle-axes'));
    expect(useDocumentStore.getState().document.viewport.showAxes).toBe(false);

    fireEvent.click(getByTestId('btn-toggle-grid'));
    expect(useDocumentStore.getState().document.viewport.showGrid).toBe(false);

    // Board SVG instance must remain the exact same DOM node (not recreated)
    expect(boardEl.querySelectorAll('svg').length).toBeLessThanOrEqual(1);
    expect(boardEl.querySelector('svg')).toBe(initialSvg);
  });
});

/**
 * GeoCanvas 2D — Interactive 2D Geometry Web App
 * Powered by JSXGraph + Tailwind CSS
 */

(() => {
  // =========================================================
  // 1. State & Constants
  // =========================================================
  const INITIAL_BBOX = [-10, 7, 10, -7];

  const COLORS = {
    point: '#4f46e5',        // Indigo 600
    pointSelected: '#f59e0b',// Amber 500
    segment: '#0284c7',      // Sky 600
    line: '#2563eb',         // Blue 600
    circle: '#059669',       // Emerald 600
    polygon: '#7c3aed',      // Violet 600
    perpendicular: '#e11d48',// Rose 600
    angle: '#d97706',        // Amber 600
  };

  const TYPE_META = {
    point:         { label: 'จุด',          badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200', dot: COLORS.point },
    segment:       { label: 'ส่วนของเส้นตรง', badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',         dot: COLORS.segment },
    line:          { label: 'เส้นตรง',       badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',      dot: COLORS.line },
    circle:        { label: 'วงกลม',         badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: COLORS.circle },
    polygon:       { label: 'รูปหลายเหลี่ยม',  badgeBg: 'bg-violet-50 text-violet-700 border-violet-200', dot: COLORS.polygon },
    perpendicular: { label: 'เส้นตั้งฉาก',    badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',      dot: COLORS.perpendicular },
    angle:         { label: 'มุม',           badgeBg: 'bg-amber-50 text-amber-700 border-amber-200',   dot: COLORS.angle },
  };

  let currentMode = 'move';
  let snapToGrid = false;
  let showGrid = true;
  let pointCounter = 0;
  let circleCounter = 0;
  let polyCounter = 0;
  let perpCounter = 0;

  // Managed list of user-created geometric objects
  // Each entry: { id, type, name, jxgObj, meta, visible }
  let objects = [];

  // In-progress selections for multi-step tools
  let selectedPoints = [];
  let selectedLine = null;
  let polyPreviewSegments = [];

  // Pointer tracking to distinguish click vs pan drag
  let pointerDownPos = null;
  let rafScheduled = false;

  // =========================================================
  // 2. Initialize JSXGraph Board
  // =========================================================
  const board = JXG.JSXGraph.initBoard('jxgbox', {
    boundingbox: [...INITIAL_BBOX],
    axis: true,
    grid: true,
    keepaspectratio: true,
    showCopyright: false,
    showNavigation: false,
    pan: {
      enabled: true,
      needShift: false,
      needTwoFingers: false,
    },
    zoom: {
      enabled: true,
      wheel: true,
      needShift: false,
      min: 0.02,
      max: 100,
      factorX: 1.15,
      factorY: 1.15,
    },
    defaultAxes: {
      x: {
        strokeColor: '#64748b',
        strokeWidth: 1.4,
        ticks: {
          strokeColor: '#cbd5e1',
          majorHeight: -1,
          minorTicks: 1,
          label: {
            cssClass: 'axis-label',
            offset: [-4, -14],
          },
        },
      },
      y: {
        strokeColor: '#64748b',
        strokeWidth: 1.4,
        ticks: {
          strokeColor: '#cbd5e1',
          majorHeight: -1,
          minorTicks: 1,
          label: {
            cssClass: 'axis-label',
            offset: [10, 0],
          },
        },
      },
    },
  });

  // =========================================================
  // 3. DOM Elements
  // =========================================================
  const jxgBoxEl = document.getElementById('jxgbox');
  const toolbarEl = document.getElementById('toolbar');
  const modeHintText = document.getElementById('mode-hint-text');
  const modeHintDot = document.getElementById('mode-hint-dot');
  const btnFinishPoly = document.getElementById('btn-finish-poly');
  const btnCancelStep = document.getElementById('btn-cancel-step');
  const objectListEl = document.getElementById('object-list');
  const emptyStateEl = document.getElementById('empty-state');
  const objectCountEl = document.getElementById('object-count');
  const btnClearAll = document.getElementById('btn-clear-all');
  const cursorCoordsEl = document.getElementById('cursor-coords');
  const btnSnap = document.getElementById('btn-snap');
  const btnToggleGrid = document.getElementById('btn-toggle-grid');
  const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
  const sidebarEl = document.getElementById('sidebar');

  // =========================================================
  // 4. Naming & Formatting Helpers
  // =========================================================
  function nextPointName() {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const letter = alphabet[pointCounter % 26];
    const index = Math.floor(pointCounter / 26);
    pointCounter++;
    return index === 0 ? letter : `${letter}${index}`;
  }

  function fmt(num, digits = 2) {
    if (!Number.isFinite(num)) return '—';
    const cleaned = Math.abs(num) < 1e-9 ? 0 : num;
    return cleaned.toFixed(digits);
  }

  function formatLineEquation(lineObj) {
    // JSXGraph stdform: [c, a, b] represents c + a*x + b*y = 0
    if (!lineObj || !lineObj.stdform) return '—';
    const [c, a, b] = lineObj.stdform;
    if (Math.abs(a) < 1e-9 && Math.abs(b) < 1e-9) return 'ไม่สามารถระบุสมการได้';

    if (Math.abs(b) < 1e-7) {
      // Vertical line: x = -c/a
      const xVal = -c / a;
      return `x = ${fmt(xVal)}`;
    }
    const m = -a / b;
    const k = -c / b;
    if (Math.abs(m) < 1e-7) {
      return `y = ${fmt(k)}`;
    }
    const mStr = Math.abs(m - 1) < 1e-7 ? '' : Math.abs(m + 1) < 1e-7 ? '-' : fmt(m);
    if (Math.abs(k) < 1e-7) {
      return `y = ${mStr}x`;
    }
    const sign = k >= 0 ? '+' : '-';
    return `y = ${mStr}x ${sign} ${fmt(Math.abs(k))}`;
  }

  function getObjectMeasurement(entry) {
    const obj = entry.jxgObj;
    if (!obj) return '';

    switch (entry.type) {
      case 'point': {
        const x = obj.X();
        const y = obj.Y();
        return `(${fmt(x)}, ${fmt(y)})`;
      }
      case 'segment': {
        const len = obj.L();
        return `ความยาว = ${fmt(len)}`;
      }
      case 'line': {
        return formatLineEquation(obj);
      }
      case 'circle': {
        const r = obj.Radius();
        const area = Math.PI * r * r;
        return `รัศมี r = ${fmt(r)} • พื้นที่ = ${fmt(area)}`;
      }
      case 'polygon': {
        const area = obj.Area();
        const perim = obj.Perimeter();
        return `พื้นที่ = ${fmt(area)} • เส้นรอบรูป = ${fmt(perim)}`;
      }
      case 'perpendicular': {
        return formatLineEquation(obj);
      }
      case 'angle': {
        const deg = (obj.Value() * 180) / Math.PI;
        return `ขนาดมุม = ${fmt(deg, 1)}°`;
      }
      default:
        return '';
    }
  }

  function getMouseCoords(e) {
    const cPos = board.getCoordsTopLeftCorner(e, 0);
    const absPos = JXG.getPosition(e, 0);
    const dx = absPos[0] - cPos[0];
    const dy = absPos[1] - cPos[1];
    return new JXG.Coords(JXG.COORDS_BY_SCREEN, [dx, dy], board);
  }

  function getScreenPos(e) {
    const pos = JXG.getPosition(e, 0);
    return { x: pos[0], y: pos[1] };
  }

  // =========================================================
  // 5. Geometry Creation Functions
  // =========================================================
  function registerObject(type, name, jxgObj, meta = {}) {
    const entry = {
      id: jxgObj.id,
      type,
      name,
      jxgObj,
      meta,
      visible: true,
    };
    objects.push(entry);
    renderSidebar();
    return entry;
  }

  function createPointAt(x, y) {
    const px = snapToGrid ? Math.round(x * 2) / 2 : x;
    const py = snapToGrid ? Math.round(y * 2) / 2 : y;
    const name = nextPointName();

    const pt = board.create('point', [px, py], {
      name,
      size: 4,
      fillColor: COLORS.point,
      strokeColor: '#ffffff',
      strokeWidth: 2,
      highlightFillColor: '#4338ca',
      highlightStrokeColor: '#c7d2fe',
      highlightStrokeWidth: 3,
      snapToGrid: snapToGrid,
      snapSizeX: 0.5,
      snapSizeY: 0.5,
      label: {
        offset: [8, 10],
        fontSize: 13,
        color: '#1e293b',
        cssStyle: 'font-weight: 600;',
      },
    });

    registerObject('point', `จุด ${name}`, pt, { shortName: name });
    return pt;
  }

  function createSegmentBetween(p1, p2) {
    const name = `ส่วนของเส้นตรง ${p1.name}${p2.name}`;
    const seg = board.create('segment', [p1, p2], {
      strokeColor: COLORS.segment,
      strokeWidth: 2.5,
      highlightStrokeColor: '#0369a1',
      highlightStrokeWidth: 3.5,
      fixed: true,
    });
    registerObject('segment', name, seg, { p1, p2 });
    return seg;
  }

  function createLineBetween(p1, p2) {
    const name = `เส้นตรง ${p1.name}${p2.name}`;
    const line = board.create('line', [p1, p2], {
      strokeColor: COLORS.line,
      strokeWidth: 2.2,
      highlightStrokeColor: '#1d4ed8',
      highlightStrokeWidth: 3.2,
      fixed: true,
    });
    registerObject('line', name, line, { p1, p2 });
    return line;
  }

  function createCircleFrom(center, edgePt) {
    circleCounter++;
    const name = `วงกลม c${circleCounter} (${center.name}, ${edgePt.name})`;
    const circ = board.create('circle', [center, edgePt], {
      strokeColor: COLORS.circle,
      strokeWidth: 2.3,
      fillColor: COLORS.circle,
      fillOpacity: 0.05,
      highlightStrokeColor: '#047857',
      highlightStrokeWidth: 3.2,
      fixed: true,
    });
    registerObject('circle', name, circ, { center, edgePt });
    return circ;
  }

  function createPolygonFrom(pts) {
    polyCounter++;
    const vertNames = pts.map((p) => p.name).join('');
    const name = `รูปหลายเหลี่ยม ${vertNames}`;
    const poly = board.create('polygon', pts, {
      fillColor: COLORS.polygon,
      fillOpacity: 0.14,
      highlightFillColor: COLORS.polygon,
      highlightFillOpacity: 0.24,
      borders: {
        strokeColor: COLORS.polygon,
        strokeWidth: 2.2,
        highlightStrokeColor: '#5b21b6',
        highlightStrokeWidth: 3,
      },
      vertices: {
        visible: true,
      },
      withLines: true,
    });
    registerObject('polygon', name, poly, { vertices: [...pts] });
    return poly;
  }

  function createPerpendicularFrom(lineObj, pt) {
    perpCounter++;
    const name = `เส้นตั้งฉาก p${perpCounter} (ผ่าน ${pt.name})`;
    const perp = board.create('perpendicular', [lineObj, pt], {
      strokeColor: COLORS.perpendicular,
      strokeWidth: 2.2,
      dash: 2,
      highlightStrokeColor: '#be123c',
      highlightStrokeWidth: 3.2,
    });
    registerObject('perpendicular', name, perp, { lineObj, pt });
    return perp;
  }

  function createAngleFrom(p1, vertex, p2) {
    const name = `มุม ∠${p1.name}${vertex.name}${p2.name}`;
    let ang;
    ang = board.create('angle', [p1, vertex, p2], {
      radius: 1.1,
      fillColor: COLORS.angle,
      fillOpacity: 0.18,
      strokeColor: COLORS.angle,
      strokeWidth: 2,
      orthoType: 'square',
      orthoSensitivity: 0.5,
      name: () => (ang ? `${fmt((ang.Value() * 180) / Math.PI, 1)}°` : ''),
      label: {
        color: '#b45309',
        fontSize: 12,
        cssStyle: 'font-weight: 600;',
      },
    });
    registerObject('angle', name, ang, { p1, vertex, p2 });
    return ang;
  }

  // =========================================================
  // 6. Selection & Visual Highlight Helpers
  // =========================================================
  function highlightPoint(pt, active) {
    if (!pt || !board.objects[pt.id]) return;
    pt.setAttribute({
      fillColor: active ? COLORS.pointSelected : COLORS.point,
      size: active ? 5.5 : 4,
    });
  }

  function highlightLine(lineObj, active) {
    if (!lineObj || !board.objects[lineObj.id]) return;
    if (active) {
      lineObj._origStrokeColor = lineObj._origStrokeColor || lineObj.getAttribute('strokeColor');
      lineObj._origStrokeWidth = lineObj._origStrokeWidth || lineObj.getAttribute('strokeWidth');
      lineObj.setAttribute({ strokeColor: COLORS.pointSelected, strokeWidth: 3.5 });
    } else {
      lineObj.setAttribute({
        strokeColor: lineObj._origStrokeColor || COLORS.line,
        strokeWidth: lineObj._origStrokeWidth || 2.2,
      });
    }
  }

  function clearPolyPreview() {
    polyPreviewSegments.forEach((seg) => {
      if (board.objects[seg.id]) board.removeObject(seg);
    });
    polyPreviewSegments = [];
  }

  function resetToolStep() {
    selectedPoints.forEach((pt) => highlightPoint(pt, false));
    selectedPoints = [];
    if (selectedLine) {
      highlightLine(selectedLine, false);
      selectedLine = null;
    }
    clearPolyPreview();
    updateModeHint();
  }

  function findExistingPointUnderMouse(e) {
    const under = board.getAllObjectsUnderMouse(e);
    for (const el of under) {
      if (el.elType === 'point' && objects.some((o) => o.id === el.id && o.visible)) {
        return el;
      }
    }
    return null;
  }

  function findExistingLineUnderMouse(e) {
    const under = board.getAllObjectsUnderMouse(e);
    const validTypes = new Set(['line', 'segment', 'perpendicular', 'parallel']);
    for (const el of under) {
      if (validTypes.has(el.elType) && el.visProp && el.visProp.visible !== false) {
        // Ignore axes
        if (el.id === board.defaultAxes?.x?.id || el.id === board.defaultAxes?.y?.id) continue;
        // Ignore preview segments
        if (polyPreviewSegments.some((s) => s.id === el.id)) continue;
        return el;
      }
    }
    return null;
  }

  function getOrCreatePoint(e) {
    const existing = findExistingPointUnderMouse(e);
    if (existing) return existing;
    const coords = getMouseCoords(e);
    return createPointAt(coords.usrCoords[1], coords.usrCoords[2]);
  }

  // =========================================================
  // 7. Board Interaction Handling
  // =========================================================
  function handleBoardClick(e) {
    if (currentMode === 'move') return;

    if (currentMode === 'point') {
      const coords = getMouseCoords(e);
      createPointAt(coords.usrCoords[1], coords.usrCoords[2]);
      return;
    }

    if (currentMode === 'segment' || currentMode === 'line' || currentMode === 'circle') {
      const pt = getOrCreatePoint(e);
      if (selectedPoints.length === 0) {
        selectedPoints.push(pt);
        highlightPoint(pt, true);
        updateModeHint();
      } else {
        const p1 = selectedPoints[0];
        if (p1.id === pt.id) return; // Ignore clicking same point
        if (currentMode === 'segment') createSegmentBetween(p1, pt);
        else if (currentMode === 'line') createLineBetween(p1, pt);
        else if (currentMode === 'circle') createCircleFrom(p1, pt);
        resetToolStep();
      }
      return;
    }

    if (currentMode === 'polygon') {
      const existingPt = findExistingPointUnderMouse(e);
      // Close polygon if user clicks the starting vertex with >= 3 vertices
      if (existingPt && selectedPoints.length >= 3 && existingPt.id === selectedPoints[0].id) {
        const pts = [...selectedPoints];
        resetToolStep();
        createPolygonFrom(pts);
        return;
      }

      const pt = existingPt || getOrCreatePoint(e);
      // Prevent duplicating the immediately previous vertex
      if (selectedPoints.length > 0 && selectedPoints[selectedPoints.length - 1].id === pt.id) {
        return;
      }

      if (selectedPoints.length > 0) {
        const prev = selectedPoints[selectedPoints.length - 1];
        const preview = board.create('segment', [prev, pt], {
          strokeColor: COLORS.polygon,
          strokeWidth: 2,
          dash: 2,
          fixed: true,
          highlight: false,
        });
        polyPreviewSegments.push(preview);
      }

      selectedPoints.push(pt);
      highlightPoint(pt, true);
      updateModeHint();
      return;
    }

    if (currentMode === 'perpendicular') {
      const clickedPt = findExistingPointUnderMouse(e);
      const clickedLine = findExistingLineUnderMouse(e);

      // Prefer picking a line if we don't have one yet and user didn't directly click a point
      if (!selectedLine && clickedLine && !clickedPt) {
        selectedLine = clickedLine;
        highlightLine(selectedLine, true);
      } else if (selectedPoints.length === 0 && (clickedPt || selectedLine)) {
        const pt = clickedPt || getOrCreatePoint(e);
        selectedPoints.push(pt);
        highlightPoint(pt, true);
      } else if (!selectedLine && clickedLine) {
        selectedLine = clickedLine;
        highlightLine(selectedLine, true);
      } else if (selectedPoints.length === 0 && !clickedLine) {
        const pt = getOrCreatePoint(e);
        selectedPoints.push(pt);
        highlightPoint(pt, true);
      }

      if (selectedLine && selectedPoints.length === 1) {
        const lineObj = selectedLine;
        const pt = selectedPoints[0];
        resetToolStep();
        createPerpendicularFrom(lineObj, pt);
      } else {
        updateModeHint();
      }
      return;
    }

    if (currentMode === 'angle') {
      const pt = getOrCreatePoint(e);
      if (selectedPoints.some((p) => p.id === pt.id)) return;
      selectedPoints.push(pt);
      highlightPoint(pt, true);

      if (selectedPoints.length === 3) {
        const [p1, vertex, p2] = selectedPoints;
        resetToolStep();
        createAngleFrom(p1, vertex, p2);
      } else {
        updateModeHint();
      }
    }
  }

  board.on('down', (e) => {
    pointerDownPos = getScreenPos(e);
  });

  board.on('up', (e) => {
    if (!pointerDownPos) return;
    const upPos = getScreenPos(e);
    const dist = Math.hypot(upPos.x - pointerDownPos.x, upPos.y - pointerDownPos.y);
    pointerDownPos = null;

    // Only treat as a click if pointer barely moved (allows smooth panning even in draw modes)
    if (dist < 6) {
      handleBoardClick(e);
    }
  });

  board.on('move', (e) => {
    const coords = getMouseCoords(e);
    if (coords && coords.usrCoords) {
      const x = coords.usrCoords[1];
      const y = coords.usrCoords[2];
      if (Number.isFinite(x) && Number.isFinite(y)) {
        cursorCoordsEl.textContent = `(${fmt(x)}, ${fmt(y)})`;
      }
    }
  });

  // Real-time sidebar value updates on board changes (60fps throttled via rAF)
  board.on('update', () => {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      updateSidebarValues();
    });
  });

  // =========================================================
  // 8. Mode Switching & Guidance Pill
  // =========================================================
  function setMode(mode) {
    currentMode = mode;
    resetToolStep();

    // Update toolbar button active state
    toolbarEl.querySelectorAll('.tool-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    // Update cursor class
    jxgBoxEl.classList.toggle('mode-move', mode === 'move');
    jxgBoxEl.classList.toggle('mode-draw', mode !== 'move');

    updateModeHint();
  }

  function updateModeHint() {
    let text = '';
    let dotColor = 'bg-indigo-400';
    const hasStep = selectedPoints.length > 0 || selectedLine !== null;

    switch (currentMode) {
      case 'move':
        text = 'คลิกและลากจุดเพื่อเคลื่อนย้าย หรือลากพื้นที่ว่างเพื่อเลื่อนกระดาน';
        dotColor = 'bg-indigo-400';
        break;
      case 'point':
        text = 'คลิกบนกระดานเพื่อวางจุดใหม่';
        dotColor = 'bg-indigo-400';
        break;
      case 'segment':
        dotColor = 'bg-sky-400';
        text = selectedPoints.length === 0
          ? 'คลิกเลือกหรือสร้างจุดเริ่มต้นของส่วนของเส้นตรง'
          : `เลือกจุดปลายสำหรับส่วนของเส้นตรงจากจุด ${selectedPoints[0].name}`;
        break;
      case 'line':
        dotColor = 'bg-blue-400';
        text = selectedPoints.length === 0
          ? 'คลิกเลือกหรือสร้างจุดที่ 1 ของเส้นตรง'
          : `เลือกจุดที่ 2 เพื่อลากเส้นตรงผ่านจุด ${selectedPoints[0].name}`;
        break;
      case 'circle':
        dotColor = 'bg-emerald-400';
        text = selectedPoints.length === 0
          ? 'คลิกเลือกหรือสร้างจุดศูนย์กลางของวงกลม'
          : `คลิกวางจุดบนเส้นรอบวง (จุดศูนย์กลาง ${selectedPoints[0].name})`;
        break;
      case 'polygon':
        dotColor = 'bg-violet-400';
        if (selectedPoints.length === 0) {
          text = 'คลิกวางจุดยอดจุดที่ 1 ของรูปหลายเหลี่ยม';
        } else if (selectedPoints.length < 3) {
          text = `วางแล้ว ${selectedPoints.length} จุด — คลิกเพิ่มจุดยอดต่อไป (อย่างน้อย 3 จุด)`;
        } else {
          text = `วางแล้ว ${selectedPoints.length} จุด — คลิกจุดแรก (${selectedPoints[0].name}) หรือกด "ปิดรูป"`;
        }
        break;
      case 'perpendicular':
        dotColor = 'bg-rose-400';
        if (!selectedLine && selectedPoints.length === 0) {
          text = 'คลิกเลือกเส้นตรง/ส่วนของเส้นตรง และจุดที่ต้องการให้เส้นตั้งฉากผ่าน';
        } else if (selectedLine && selectedPoints.length === 0) {
          text = 'เลือกเส้นอ้างอิงแล้ว — คลิกเลือกหรือวางจุดที่ต้องการให้เส้นตั้งฉากผ่าน';
        } else {
          text = `เลือกจุด ${selectedPoints[0].name} แล้ว — คลิกเลือกเส้นตรงหรือส่วนของเส้นตรงอ้างอิง`;
        }
        break;
      case 'angle':
        dotColor = 'bg-amber-400';
        if (selectedPoints.length === 0) {
          text = 'วัดมุม: คลิกจุดที่ 1 (แขนมุมแรก)';
        } else if (selectedPoints.length === 1) {
          text = `วัดมุม: คลิกจุดที่ 2 (จุดยอดมุม) — เลือกแล้ว ${selectedPoints[0].name}`;
        } else {
          text = `วัดมุม: คลิกจุดที่ 3 (แขนมุมที่สอง) — เลือกแล้ว ${selectedPoints[0].name} → ${selectedPoints[1].name}`;
        }
        break;
    }

    modeHintText.textContent = text;
    modeHintDot.className = `w-2 h-2 rounded-full shrink-0 ${dotColor}`;
    btnCancelStep.classList.toggle('hidden', !hasStep);
    btnFinishPoly.classList.toggle('hidden', !(currentMode === 'polygon' && selectedPoints.length >= 3));
  }

  // =========================================================
  // 9. Sidebar Rendering & Real-time Updates
  // =========================================================
  function syncObjectsWithBoard() {
    // Clean up any objects whose underlying JSXGraph element was cascade-removed
    objects = objects.filter((entry) => Boolean(board.objects[entry.id]));
  }

  function renderSidebar() {
    syncObjectsWithBoard();
    objectCountEl.textContent = String(objects.length);
    btnClearAll.disabled = objects.length === 0;

    if (objects.length === 0) {
      objectListEl.innerHTML = '';
      objectListEl.appendChild(emptyStateEl);
      emptyStateEl.classList.remove('hidden');
      return;
    }

    emptyStateEl.classList.add('hidden');
    const frag = document.createDocumentFragment();

    // Render newest objects at top or in creation order (creation order matches GeoGebra)
    objects.forEach((entry) => {
      const meta = TYPE_META[entry.type] || TYPE_META.point;
      const card = document.createElement('div');
      card.className = `obj-card${entry.visible ? '' : ' is-hidden'}`;
      card.dataset.objId = entry.id;

      card.innerHTML = `
        <div class="flex items-start gap-2.5 min-w-0 flex-1">
          <span class="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0" style="background-color: ${meta.dot}"></span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-sm font-semibold text-slate-800 truncate">${escapeHtml(entry.name)}</span>
              <span class="text-[10px] font-medium px-1.5 py-0.5 rounded-md border ${meta.badgeBg}">${meta.label}</span>
            </div>
            <div class="mt-1 text-xs font-mono text-slate-600 break-words" data-obj-val="${entry.id}">
              ${escapeHtml(getObjectMeasurement(entry))}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-0.5 shrink-0">
          <button class="btn-toggle-vis p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition" data-id="${entry.id}" title="${entry.visible ? 'ซ่อนวัตถุ' : 'แสดงวัตถุ'}">
            ${entry.visible
              ? `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`
              : `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
            }
          </button>
          <button class="btn-delete-obj p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" data-id="${entry.id}" title="ลบวัตถุนี้">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6"/><path d="M14 11v6"/>
            </svg>
          </button>
        </div>
      `;

      frag.appendChild(card);
    });

    objectListEl.innerHTML = '';
    objectListEl.appendChild(frag);
  }

  function updateSidebarValues() {
    for (const entry of objects) {
      const valEl = objectListEl.querySelector(`[data-obj-val="${CSS.escape(entry.id)}"]`);
      if (valEl) {
        valEl.textContent = getObjectMeasurement(entry);
      }
    }
  }

  function toggleObjectVisibility(id) {
    const entry = objects.find((o) => o.id === id);
    if (!entry || !entry.jxgObj) return;
    entry.visible = !entry.visible;
    entry.jxgObj.setAttribute({ visible: entry.visible });
    // Also toggle polygon borders if it's a polygon
    if (entry.type === 'polygon' && entry.jxgObj.borders) {
      entry.jxgObj.borders.forEach((b) => b.setAttribute({ visible: entry.visible }));
    }
    board.update();
    renderSidebar();
  }

  function deleteObjectById(id) {
    const entry = objects.find((o) => o.id === id);
    if (!entry) return;

    // Cancel any in-progress selection involving this object
    if (selectedPoints.some((p) => p.id === id) || (selectedLine && selectedLine.id === id)) {
      resetToolStep();
    }

    if (board.objects[id]) {
      board.removeObject(entry.jxgObj);
    }
    syncObjectsWithBoard();
    board.update();
    renderSidebar();
  }

  function clearAllObjects() {
    resetToolStep();
    // Remove in reverse order (dependents first)
    const toRemove = [...objects].reverse();
    board.suspendUpdate();
    for (const entry of toRemove) {
      if (board.objects[entry.id]) {
        board.removeObject(entry.jxgObj);
      }
    }
    board.unsuspendUpdate();

    objects = [];
    pointCounter = 0;
    circleCounter = 0;
    polyCounter = 0;
    perpCounter = 0;
    renderSidebar();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =========================================================
  // 10. UI Event Listeners
  // =========================================================
  toolbarEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.tool-btn');
    if (!btn) return;
    setMode(btn.dataset.mode);
  });

  btnCancelStep.addEventListener('click', () => {
    resetToolStep();
  });

  btnFinishPoly.addEventListener('click', () => {
    if (currentMode === 'polygon' && selectedPoints.length >= 3) {
      const pts = [...selectedPoints];
      resetToolStep();
      createPolygonFrom(pts);
    }
  });

  // Sidebar delegation (visibility & delete)
  objectListEl.addEventListener('click', (e) => {
    const delBtn = e.target.closest('.btn-delete-obj');
    if (delBtn) {
      deleteObjectById(delBtn.dataset.id);
      return;
    }
    const visBtn = e.target.closest('.btn-toggle-vis');
    if (visBtn) {
      toggleObjectVisibility(visBtn.dataset.id);
    }
  });

  btnClearAll.addEventListener('click', () => {
    if (objects.length === 0) return;
    clearAllObjects();
  });

  // Zoom & View Controls
  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    board.zoomIn();
  });

  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    board.zoomOut();
  });

  document.getElementById('btn-reset-view').addEventListener('click', () => {
    board.setBoundingBox([...INITIAL_BBOX], true);
  });

  // Snap to Grid Toggle
  btnSnap.addEventListener('click', () => {
    snapToGrid = !snapToGrid;
    btnSnap.classList.toggle('active', snapToGrid);
    objects.forEach((entry) => {
      if (entry.type === 'point' && entry.jxgObj) {
        entry.jxgObj.setAttribute({ snapToGrid });
      }
    });
  });

  // Grid Visibility Toggle
  btnToggleGrid.addEventListener('click', () => {
    showGrid = !showGrid;
    btnToggleGrid.classList.toggle('active', showGrid);
    if (board.grids && board.grids.length > 0) {
      board.grids.forEach((g) => g.setAttribute({ visible: showGrid }));
      board.update();
    }
  });

  // Sidebar Toggle
  btnToggleSidebar.addEventListener('click', () => {
    const isCollapsed = sidebarEl.classList.toggle('collapsed');
    btnToggleSidebar.classList.toggle('active', !isCollapsed);
    // Resize JSXGraph board after sidebar transition completes
    setTimeout(() => {
      board.resizeContainer(jxgBoxEl.clientWidth, jxgBoxEl.clientHeight);
    }, 220);
  });

  // Keyboard shortcuts
  const KEY_TO_MODE = {
    '1': 'move',
    '2': 'point',
    '3': 'segment',
    '4': 'line',
    '5': 'circle',
    '6': 'polygon',
    '7': 'perpendicular',
    '8': 'angle',
  };

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      if (selectedPoints.length > 0 || selectedLine) {
        resetToolStep();
      } else {
        setMode('move');
      }
      return;
    }

    if (e.key === 'Enter' && currentMode === 'polygon' && selectedPoints.length >= 3) {
      const pts = [...selectedPoints];
      resetToolStep();
      createPolygonFrom(pts);
      return;
    }

    if (KEY_TO_MODE[e.key]) {
      setMode(KEY_TO_MODE[e.key]);
    }
  });

  // Keep board responsive on window resize
  window.addEventListener('resize', () => {
    board.resizeContainer(jxgBoxEl.clientWidth, jxgBoxEl.clientHeight);
  });

  // Initialize default state
  setMode('move');
  renderSidebar();
})();

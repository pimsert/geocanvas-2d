export type Locale = 'th' | 'en';

export interface Messages {
  appName: string;
  appSubtitle: string;
  phaseBadge: string;
  menus: {
    newCanvas: string;
    undo: string;
    redo: string;
    toggleAxes: string;
    toggleGrid: string;
    resetViewport: string;
    toggleExplorer: string;
    toggleInspector: string;
    switchThemeLight: string;
    switchThemeDark: string;
    switchLanguage: string;
  };
  tools: {
    select: string;
    point: string;
    segment: string;
    line: string;
    circle: string;
    polygon: string;
    perpendicular: string;
    angle: string;
    comingPhase2: string;
    comingPhase3: string;
    comingPhase4: string;
  };
  hints: {
    select: string;
    point: string;
    dragging: string;
  };
  explorer: {
    title: string;
    emptyTitle: string;
    emptySubtitle: string;
    freePoint: string;
    showObject: string;
    hideObject: string;
    deleteObject: string;
  };
  inspector: {
    title: string;
    empty: string;
    objectId: string;
    name: string;
    coordinates: string;
    color: string;
    size: string;
    visibility: string;
    visible: string;
    hidden: string;
    delete: string;
  };
  commandBar: {
    label: string;
    placeholder: string;
    badge: string;
  };
  statusBar: {
    objects: string;
    history: string;
    zoom: string;
    coords: string;
    scaleLocked: string;
  };
  viewport: {
    zoomIn: string;
    zoomOut: string;
    reset: string;
  };
}

export const MESSAGES: Record<Locale, Messages> = {
  th: {
    appName: 'ThaiGeo Studio',
    appSubtitle: 'เรขาคณิตพลวัต 2 มิติ',
    phaseBadge: 'Phase 1',
    menus: {
      newCanvas: 'ล้างกระดานใหม่',
      undo: 'เลิกทำ (Ctrl+Z)',
      redo: 'ทำซ้ำ (Ctrl+Y)',
      toggleAxes: 'แสดง/ซ่อนแกนพิกัด',
      toggleGrid: 'แสดง/ซ่อนตารางกริด',
      resetViewport: 'รีเซ็ตมุมมอง (1:1)',
      toggleExplorer: 'แสดง/ซ่อนรายการวัตถุ',
      toggleInspector: 'แสดง/ซ่อนคุณสมบัติ',
      switchThemeLight: 'สลับเป็นโหมดสว่าง',
      switchThemeDark: 'สลับเป็นโหมดมืด',
      switchLanguage: 'เปลี่ยนภาษา (TH/EN)',
    },
    tools: {
      select: 'เลือก / ลาก',
      point: 'วางจุดอิสระ',
      segment: 'ส่วนของเส้นตรง',
      line: 'เส้นตรง',
      circle: 'วงกลม',
      polygon: 'รูปหลายเหลี่ยม',
      perpendicular: 'เส้นตั้งฉาก',
      angle: 'วัดมุม',
      comingPhase2: 'พร้อมใช้งานใน Phase 2',
      comingPhase3: 'พร้อมใช้งานใน Phase 3',
      comingPhase4: 'พร้อมใช้งานใน Phase 4',
    },
    hints: {
      select: 'คลิกเลือกหรือลากจุดอิสระ • ลากพื้นที่ว่างเพื่อเลื่อนกระดาน',
      point: 'คลิกบนกระดานเพื่อวางจุดอิสระใหม่ (กด Esc เพื่อกลับโหมดเลือก)',
      dragging: 'กำลังลากจุด — ปล่อยเมาส์เพื่อบันทึก หรือกด Esc เพื่อยกเลิก',
    },
    explorer: {
      title: 'รายการวัตถุ',
      emptyTitle: 'ยังไม่มีวัตถุบนกระดาน',
      emptySubtitle: 'เลือกเครื่องมือ "วางจุดอิสระ" แล้วคลิกบนกระดานเพื่อเริ่มต้น',
      freePoint: 'จุดอิสระ',
      showObject: 'แสดงวัตถุ',
      hideObject: 'ซ่อนวัตถุ',
      deleteObject: 'ลบวัตถุ',
    },
    inspector: {
      title: 'คุณสมบัติวัตถุ',
      empty: 'เลือกวัตถุบนกระดานหรือจากรายการด้านซ้ายเพื่อแก้ไขคุณสมบัติ',
      objectId: 'รหัสอ้างอิง (Stable ID)',
      name: 'ชื่อป้ายกำกับ',
      coordinates: 'พิกัด (x, y)',
      color: 'สีจุด',
      size: 'ขนาดจุด',
      visibility: 'การแสดงผล',
      visible: 'แสดงอยู่',
      hidden: 'ซ่อนอยู่',
      delete: 'ลบวัตถุนี้',
    },
    commandBar: {
      label: 'คำสั่งคณิตศาสตร์',
      placeholder: 'ช่องป้อนคำสั่งคณิตศาสตร์ เช่น Point(2, 3), Line(A, B) — เปิดใช้งานใน Phase 4',
      badge: 'Phase 4',
    },
    statusBar: {
      objects: 'วัตถุ',
      history: 'ประวัติ',
      zoom: 'ซูม',
      coords: 'พิกัด',
      scaleLocked: 'สเกล X:Y = 1:1',
    },
    viewport: {
      zoomIn: 'ซูมเข้า',
      zoomOut: 'ซูมออก',
      reset: 'รีเซ็ต',
    },
  },
  en: {
    appName: 'ThaiGeo Studio',
    appSubtitle: '2D Dynamic Geometry',
    phaseBadge: 'Phase 1',
    menus: {
      newCanvas: 'New Canvas',
      undo: 'Undo (Ctrl+Z)',
      redo: 'Redo (Ctrl+Y)',
      toggleAxes: 'Toggle Axes',
      toggleGrid: 'Toggle Grid',
      resetViewport: 'Reset Viewport (1:1)',
      toggleExplorer: 'Toggle Object Explorer',
      toggleInspector: 'Toggle Properties Inspector',
      switchThemeLight: 'Switch to Light Theme',
      switchThemeDark: 'Switch to Dark Theme',
      switchLanguage: 'Switch Language (TH/EN)',
    },
    tools: {
      select: 'Select / Move',
      point: 'Free Point',
      segment: 'Segment',
      line: 'Line',
      circle: 'Circle',
      polygon: 'Polygon',
      perpendicular: 'Perpendicular',
      angle: 'Angle',
      comingPhase2: 'Scheduled for Phase 2',
      comingPhase3: 'Scheduled for Phase 3',
      comingPhase4: 'Scheduled for Phase 4',
    },
    hints: {
      select: 'Click or drag a free point • Drag empty canvas to pan',
      point: 'Click anywhere on the board to create a free point (Esc to cancel)',
      dragging: 'Dragging point — release to commit or press Esc to cancel',
    },
    explorer: {
      title: 'Object Explorer',
      emptyTitle: 'No objects on board',
      emptySubtitle: 'Select the "Free Point" tool and click on the board to begin.',
      freePoint: 'Free Point',
      showObject: 'Show object',
      hideObject: 'Hide object',
      deleteObject: 'Delete object',
    },
    inspector: {
      title: 'Properties',
      empty: 'Select an object on the board or explorer to edit its properties.',
      objectId: 'Stable Object ID',
      name: 'Label Name',
      coordinates: 'Coordinates (x, y)',
      color: 'Point Color',
      size: 'Point Size',
      visibility: 'Visibility',
      visible: 'Visible',
      hidden: 'Hidden',
      delete: 'Delete Object',
    },
    commandBar: {
      label: 'Math Command',
      placeholder: 'Mathematical command bar e.g. Point(2, 3), Line(A, B) — scheduled for Phase 4',
      badge: 'Phase 4',
    },
    statusBar: {
      objects: 'Objects',
      history: 'History',
      zoom: 'Zoom',
      coords: 'Coords',
      scaleLocked: 'Equal Scale 1:1',
    },
    viewport: {
      zoomIn: 'Zoom In',
      zoomOut: 'Zoom Out',
      reset: 'Reset',
    },
  },
};

export type Locale = 'th' | 'en';

export interface Messages {
  appName: string;
  appSubtitle: string;
  phaseBadge: string;
  menus: {
    newCanvas: string;
    demos: string;
    undo: string;
    redo: string;
    toggleAxes: string;
    toggleGrid: string;
    toggleSnap: string;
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
    point_on_object: string;
    line: string;
    segment: string;
    ray: string;
    vector: string;
    circle_center_point: string;
    circle_center_radius: string;
    circle_three_points: string;
    triangle: string;
    polygon: string;
    regular_polygon: string;
    text: string;
    perpendicular: string;
    angle: string;
    comingPhase3: string;
    comingPhase4: string;
    radiusLabel: string;
    sidesLabel: string;
    ccw: string;
    cw: string;
    textLabel: string;
    finishPolygon: string;
    cancelStep: string;
  };
  hints: {
    select: string;
    point: string;
    point_on_object: string;
    line: string;
    segment: string;
    ray: string;
    vector: string;
    circle_center_point: string;
    circle_center_radius: string;
    circle_three_points: string;
    triangle: string;
    polygon: string;
    regular_polygon: string;
    text: string;
    dragging: string;
  };
  kinds: {
    free_point: string;
    point_on_object: string;
    line_two_points: string;
    segment_two_points: string;
    ray_two_points: string;
    vector_two_points: string;
    circle_center_point: string;
    circle_center_radius: string;
    circle_three_points: string;
    triangle: string;
    polygon: string;
    regular_polygon: string;
    text_annotation: string;
  };
  explorer: {
    title: string;
    emptyTitle: string;
    emptySubtitle: string;
    showObject: string;
    hideObject: string;
    deleteObject: string;
    undefinedStatus: string;
    selfIntersecting: string;
    confirmDeleteTitle: string;
    confirmDeleteBody: string;
    confirmDeleteBtn: string;
    cancelBtn: string;
  };
  inspector: {
    title: string;
    empty: string;
    objectId: string;
    name: string;
    status: string;
    defined: string;
    undefined: string;
    coordinates: string;
    measurement: string;
    color: string;
    fillColor: string;
    fillOpacity: string;
    size: string;
    strokeWidth: string;
    lineStyle: string;
    solid: string;
    dotted: string;
    dashed: string;
    dashDot: string;
    radius: string;
    sides: string;
    orientation: string;
    textContent: string;
    labelVisible: string;
    locked: string;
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
    phaseBadge: 'Phase 2',
    menus: {
      newCanvas: 'ล้างกระดานใหม่',
      demos: 'ตัวอย่าง (Demo)',
      undo: 'เลิกทำ (Ctrl+Z)',
      redo: 'ทำซ้ำ (Ctrl+Y)',
      toggleAxes: 'แสดง/ซ่อนแกนพิกัด',
      toggleGrid: 'แสดง/ซ่อนตารางกริด',
      toggleSnap: 'ดูดติดตารางกริด',
      resetViewport: 'รีเซ็ตมุมมอง (1:1)',
      toggleExplorer: 'แสดง/ซ่อนรายการวัตถุ',
      toggleInspector: 'แสดง/ซ่อนคุณสมบัติ',
      switchThemeLight: 'สลับเป็นโหมดสว่าง',
      switchThemeDark: 'สลับเป็นโหมดมืด',
      switchLanguage: 'เปลี่ยนภาษา (TH/EN)',
    },
    tools: {
      select: 'เลือก/ลาก',
      point: 'จุดอิสระ',
      point_on_object: 'จุดบนวัตถุ',
      line: 'เส้นตรง',
      segment: 'ส่วนของเส้นตรง',
      ray: 'รังสี',
      vector: 'เวกเตอร์',
      circle_center_point: 'วงกลม (2 จุด)',
      circle_center_radius: 'วงกลม (รัศมี)',
      circle_three_points: 'วงกลม (3 จุด)',
      triangle: 'สามเหลี่ยม',
      polygon: 'รูปหลายเหลี่ยม',
      regular_polygon: 'หลายเหลี่ยมด้านเท่า',
      text: 'ข้อความ',
      perpendicular: 'เส้นตั้งฉาก',
      angle: 'วัดมุม',
      comingPhase3: 'พร้อมใช้งานใน Phase 3',
      comingPhase4: 'พร้อมใช้งานใน Phase 4',
      radiusLabel: 'รัศมี r',
      sidesLabel: 'จำนวนด้าน n',
      ccw: 'ทวนเข็ม (CCW)',
      cw: 'ตามเข็ม (CW)',
      textLabel: 'ข้อความ',
      finishPolygon: 'ปิดรูป',
      cancelStep: 'ยกเลิก',
    },
    hints: {
      select: 'คลิกเลือกหรือลากจุด • ลากพื้นที่ว่างเพื่อเลื่อนกระดาน',
      point: 'คลิกบนกระดานเพื่อวางจุดอิสระใหม่ (Esc เพื่อกลับโหมดเลือก)',
      point_on_object: 'คลิกบนเส้นตรง ส่วนของเส้นตรง รังสี วงกลม หรือขอบรูปหลายเหลี่ยม',
      line: 'เลือกหรือวาง 2 จุดเพื่อสร้างเส้นตรง',
      segment: 'เลือกหรือวาง 2 จุดเพื่อสร้างส่วนของเส้นตรง',
      ray: 'เลือกจุดเริ่มต้นและจุดกำหนดทิศทางของรังสี',
      vector: 'เลือกจุดเริ่มต้นและจุดปลายของเวกเตอร์',
      circle_center_point: 'เลือกจุดศูนย์กลาง แล้วเลือกจุดบนเส้นรอบวง',
      circle_center_radius: 'กำหนดรัศมีด้านบน แล้วคลิกเลือกจุดศูนย์กลางของวงกลม',
      circle_three_points: 'เลือกหรือวาง 3 จุดที่ไม่เรียงเป็นเส้นตรงเพื่อสร้างวงกลม',
      triangle: 'เลือกหรือวาง 3 จุดยอดเพื่อสร้างสามเหลี่ยม',
      polygon: 'คลิกวางจุดยอดอย่างน้อย 3 จุด แล้วคลิกจุดแรกหรือกด "ปิดรูป" / Enter',
      regular_polygon: 'กำหนดจำนวนด้าน แล้วเลือก 2 จุดยอดที่อยู่ติดกัน',
      text: 'พิมพ์ข้อความด้านบน แล้วคลิกบนกระดานหรือบนวัตถุเพื่อปักหมุดข้อความ',
      dragging: 'กำลังลากจุด — ปล่อยเมาส์เพื่อบันทึก หรือกด Esc เพื่อยกเลิก',
    },
    kinds: {
      free_point: 'จุดอิสระ',
      point_on_object: 'จุดบนวัตถุ',
      line_two_points: 'เส้นตรง',
      segment_two_points: 'ส่วนของเส้นตรง',
      ray_two_points: 'รังสี',
      vector_two_points: 'เวกเตอร์',
      circle_center_point: 'วงกลม (2 จุด)',
      circle_center_radius: 'วงกลม (รัศมีคงที่)',
      circle_three_points: 'วงกลมผ่าน 3 จุด',
      triangle: 'สามเหลี่ยม',
      polygon: 'รูปหลายเหลี่ยม',
      regular_polygon: 'หลายเหลี่ยมด้านเท่า',
      text_annotation: 'ข้อความ',
    },
    explorer: {
      title: 'รายการวัตถุ',
      emptyTitle: 'ยังไม่มีวัตถุบนกระดาน',
      emptySubtitle: 'เลือกเครื่องมือจากแถบด้านบน หรือเปิด "ตัวอย่าง (Demo)" เพื่อทดลอง',
      showObject: 'แสดงวัตถุ',
      hideObject: 'ซ่อนวัตถุ',
      deleteObject: 'ลบวัตถุ',
      undefinedStatus: 'ไม่นิยาม',
      selfIntersecting: 'ตัดกันเอง',
      confirmDeleteTitle: 'ยืนยันการลบวัตถุและวัตถุที่ขึ้นต่อกัน',
      confirmDeleteBody: 'การลบวัตถุนี้จะลบวัตถุที่พึ่งพากันทั้งหมดรวม',
      confirmDeleteBtn: 'ลบทั้งหมด',
      cancelBtn: 'ยกเลิก',
    },
    inspector: {
      title: 'คุณสมบัติวัตถุ',
      empty: 'เลือกวัตถุบนกระดานหรือจากรายการด้านซ้ายเพื่อแก้ไขคุณสมบัติ',
      objectId: 'รหัสอ้างอิง (Stable ID)',
      name: 'ชื่อป้ายกำกับ',
      status: 'สถานะทางคณิตศาสตร์',
      defined: 'นิยาม (Defined)',
      undefined: 'ไม่นิยาม / เสื่อมสภาพ',
      coordinates: 'พิกัด',
      measurement: 'ค่าทางคณิตศาสตร์',
      color: 'สีเส้น / จุด',
      fillColor: 'สีพื้นหลัง',
      fillOpacity: 'ความทึบสีพื้น',
      size: 'ขนาดจุด',
      strokeWidth: 'ความหนาเส้น',
      lineStyle: 'รูปแบบเส้น',
      solid: 'เส้นทึบ',
      dotted: 'จุดไข่ปลา',
      dashed: 'เส้นประ',
      dashDot: 'ประสลับจุด',
      radius: 'รัศมี r',
      sides: 'จำนวนด้าน (3–24)',
      orientation: 'ทิศทางการสร้าง',
      textContent: 'เนื้อหาข้อความ',
      labelVisible: 'แสดงป้ายชื่อ',
      locked: 'ล็อกตำแหน่ง',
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
    phaseBadge: 'Phase 2',
    menus: {
      newCanvas: 'New Canvas',
      demos: 'Examples (Demo)',
      undo: 'Undo (Ctrl+Z)',
      redo: 'Redo (Ctrl+Y)',
      toggleAxes: 'Toggle Axes',
      toggleGrid: 'Toggle Grid',
      toggleSnap: 'Snap to Grid',
      resetViewport: 'Reset Viewport (1:1)',
      toggleExplorer: 'Toggle Object Explorer',
      toggleInspector: 'Toggle Properties Inspector',
      switchThemeLight: 'Switch to Light Theme',
      switchThemeDark: 'Switch to Dark Theme',
      switchLanguage: 'Switch Language (TH/EN)',
    },
    tools: {
      select: 'Select/Move',
      point: 'Free Point',
      point_on_object: 'Point on Object',
      line: 'Line',
      segment: 'Segment',
      ray: 'Ray',
      vector: 'Vector',
      circle_center_point: 'Circle (2 pts)',
      circle_center_radius: 'Circle (Radius)',
      circle_three_points: 'Circle (3 pts)',
      triangle: 'Triangle',
      polygon: 'Polygon',
      regular_polygon: 'Regular Polygon',
      text: 'Text',
      perpendicular: 'Perpendicular',
      angle: 'Angle',
      comingPhase3: 'Scheduled for Phase 3',
      comingPhase4: 'Scheduled for Phase 4',
      radiusLabel: 'Radius r',
      sidesLabel: 'Sides n',
      ccw: 'CCW',
      cw: 'CW',
      textLabel: 'Text',
      finishPolygon: 'Finish',
      cancelStep: 'Cancel',
    },
    hints: {
      select: 'Click or drag points • Drag empty canvas to pan',
      point: 'Click anywhere on the board to place a free point (Esc to cancel)',
      point_on_object: 'Click on a line, segment, ray, circle, or polygon boundary',
      line: 'Select or place 2 points to construct a line',
      segment: 'Select or place 2 points to construct a segment',
      ray: 'Select origin point and a direction point for the ray',
      vector: 'Select initial point and terminal point for the vector',
      circle_center_point: 'Select center point, then a point on the circumference',
      circle_center_radius: 'Set radius above, then click center point',
      circle_three_points: 'Select or place 3 non-collinear points for the circle',
      triangle: 'Select or place 3 vertices to construct a triangle',
      polygon: 'Click at least 3 vertices, then click the first vertex or press Finish / Enter',
      regular_polygon: 'Set side count, then select 2 adjacent vertices',
      text: 'Enter text above, then click the board or an object to anchor it',
      dragging: 'Dragging point — release to commit or press Esc to cancel',
    },
    kinds: {
      free_point: 'Free Point',
      point_on_object: 'Point on Object',
      line_two_points: 'Line',
      segment_two_points: 'Segment',
      ray_two_points: 'Ray',
      vector_two_points: 'Vector',
      circle_center_point: 'Circle (Center+Pt)',
      circle_center_radius: 'Circle (Radius)',
      circle_three_points: 'Circle (3 Points)',
      triangle: 'Triangle',
      polygon: 'Polygon',
      regular_polygon: 'Regular Polygon',
      text_annotation: 'Text Annotation',
    },
    explorer: {
      title: 'Object Explorer',
      emptyTitle: 'No objects on board',
      emptySubtitle: 'Pick a geometry tool above or load an Example (Demo) project.',
      showObject: 'Show object',
      hideObject: 'Hide object',
      deleteObject: 'Delete object',
      undefinedStatus: 'Undefined',
      selfIntersecting: 'Self-intersecting',
      confirmDeleteTitle: 'Confirm Cascade Deletion',
      confirmDeleteBody: 'Deleting this object will also remove dependent objects. Total affected:',
      confirmDeleteBtn: 'Delete All',
      cancelBtn: 'Cancel',
    },
    inspector: {
      title: 'Properties',
      empty: 'Select an object on the board or explorer to edit its properties.',
      objectId: 'Stable Object ID',
      name: 'Label Name',
      status: 'Mathematical Status',
      defined: 'Defined',
      undefined: 'Undefined / Degenerate',
      coordinates: 'Coordinates',
      measurement: 'Mathematical Value',
      color: 'Stroke / Point Color',
      fillColor: 'Fill Color',
      fillOpacity: 'Fill Opacity',
      size: 'Point Size',
      strokeWidth: 'Stroke Width',
      lineStyle: 'Line Style',
      solid: 'Solid',
      dotted: 'Dotted',
      dashed: 'Dashed',
      dashDot: 'Dash-Dot',
      radius: 'Radius r',
      sides: 'Sides (3–24)',
      orientation: 'Orientation',
      textContent: 'Text Content',
      labelVisible: 'Show Label',
      locked: 'Lock Position',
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

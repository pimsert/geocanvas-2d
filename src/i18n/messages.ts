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
    intersect: string;
    midpoint: string;
    projection: string;
    line: string;
    segment: string;
    segment_given_length: string;
    ray: string;
    vector: string;
    perpendicular: string;
    parallel: string;
    perpendicular_bisector: string;
    angle_bisector_internal: string;
    angle_bisector_external: string;
    circle_center_point: string;
    circle_center_radius: string;
    circle_three_points: string;
    compass: string;
    semicircle: string;
    circular_arc: string;
    circumcircular_arc: string;
    circular_sector: string;
    circumcircular_sector: string;
    tangent: string;
    triangle: string;
    polygon: string;
    regular_polygon: string;
    centroid: string;
    circumcenter: string;
    incenter: string;
    orthocenter: string;
    circumcircle: string;
    incircle: string;
    distance: string;
    angle: string;
    angle_given_size: string;
    area: string;
    perimeter: string;
    slope: string;
    translate: string;
    reflect_line: string;
    reflect_point: string;
    rotate: string;
    dilate: string;
    slider: string;
    parabola: string;
    ellipse: string;
    hyperbola: string;
    general_conic: string;
    conic_five_points: string;
    parabola_four_points: string;
    polar_curve: string;
    implicit_curve: string;
    inequality_region: string;
    right_angle_marker: string;
    equal_length_marker: string;
    equal_angle_marker: string;
    parallel_marker: string;
    text: string;
    comingPhase5: string;
    radiusLabel: string;
    sidesLabel: string;
    ccw: string;
    cw: string;
    textLabel: string;
    rotateAngleLabel: string;
    dilateFactorLabel: string;
    finishPolygon: string;
    cancelStep: string;
  };
  hints: {
    select: string;
    point: string;
    point_on_object: string;
    intersect: string;
    midpoint: string;
    projection: string;
    line: string;
    segment: string;
    segment_given_length: string;
    ray: string;
    vector: string;
    perpendicular: string;
    parallel: string;
    perpendicular_bisector: string;
    angle_bisector_internal: string;
    angle_bisector_external: string;
    circle_center_point: string;
    circle_center_radius: string;
    circle_three_points: string;
    compass: string;
    semicircle: string;
    circular_arc: string;
    circumcircular_arc: string;
    circular_sector: string;
    circumcircular_sector: string;
    tangent: string;
    triangle: string;
    polygon: string;
    regular_polygon: string;
    centroid: string;
    circumcenter: string;
    incenter: string;
    orthocenter: string;
    circumcircle: string;
    incircle: string;
    distance: string;
    angle: string;
    angle_given_size: string;
    area: string;
    perimeter: string;
    slope: string;
    translate: string;
    reflect_line: string;
    reflect_point: string;
    rotate: string;
    dilate: string;
    slider: string;
    parabola: string;
    ellipse: string;
    hyperbola: string;
    general_conic: string;
    conic_five_points: string;
    parabola_four_points: string;
    polar_curve: string;
    implicit_curve: string;
    inequality_region: string;
    right_angle_marker: string;
    equal_length_marker: string;
    equal_angle_marker: string;
    parallel_marker: string;
    text: string;
    dragging: string;
  };
  kinds: {
    free_point: string;
    point_on_object: string;
    polygon_vertex: string;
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
    intersection_point: string;
    midpoint_two_points: string;
    midpoint_segment: string;
    perpendicular_line: string;
    parallel_line: string;
    perpendicular_bisector: string;
    angle_bisector: string;
    orthogonal_projection: string;
    tangent_line: string;
    tangent_point: string;
    triangle_center: string;
    incircle: string;
    circumcircle: string;
    numeric_slider: string;
    numeric_expression: string;
    measurement: string;
    point_expression: string;
    transformed_object: string;
    function_plot: string;
    parametric_curve: string;
    circular_arc: string;
    circular_sector: string;
    conic_parabola: string;
    conic_ellipse: string;
    conic_hyperbola: string;
    general_conic: string;
    conic_five_points: string;
    parabola_four_points: string;
    conic_feature: string;
    polar_curve: string;
    polar_point: string;
    implicit_curve: string;
    inequality_region: string;
    numerical_analysis: string;
    numerical_tangent: string;
    numerical_intersection: string;
    right_angle_marker: string;
    equal_length_marker: string;
    equal_angle_marker: string;
    parallel_marker: string;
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
    parents: string;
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
    appSubtitle: 'เรขาคณิตพลวัตและคณิตศาสตร์ขั้นสูง 2 มิติ',
    phaseBadge: 'Phase 6',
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
      intersect: 'จุดตัด',
      midpoint: 'จุดกึ่งกลาง / จุดศูนย์กลาง',
      projection: 'จุดฉายตั้งฉาก',
      line: 'เส้นตรง',
      segment: 'ส่วนของเส้นตรง',
      segment_given_length: 'ส่วนของเส้นตรงตามความยาว',
      ray: 'รังสี',
      vector: 'เวกเตอร์',
      perpendicular: 'เส้นตั้งฉาก',
      parallel: 'เส้นขนาน',
      perpendicular_bisector: 'เส้นแบ่งครึ่งตั้งฉาก',
      angle_bisector_internal: 'แบ่งครึ่งมุมใน',
      angle_bisector_external: 'แบ่งครึ่งมุมนอก',
      circle_center_point: 'วงกลม (2 จุด)',
      circle_center_radius: 'วงกลม (รัศมี)',
      circle_three_points: 'วงกลม (3 จุด)',
      compass: 'วงเวียน (คัดลอกรัศมี)',
      semicircle: 'ครึ่งวงกลม',
      circular_arc: 'ส่วนโค้ง (จุดศูนย์กลาง + 2 จุด)',
      circumcircular_arc: 'ส่วนโค้งผ่าน 3 จุด',
      circular_sector: 'ภาควงกลม (จุดศูนย์กลาง + 2 จุด)',
      circumcircular_sector: 'ภาควงกลมผ่าน 3 จุด',
      tangent: 'เส้นสัมผัสวงกลม',
      triangle: 'สามเหลี่ยม',
      polygon: 'หลายเหลี่ยม',
      regular_polygon: 'ด้านเท่า',
      centroid: 'จุดเซนทรอยด์ (G)',
      circumcenter: 'จุดล้อมรอบ (O)',
      incenter: 'จุดแนบใน (I)',
      orthocenter: 'จุดออร์โท (H)',
      circumcircle: 'วงกลมล้อมรอบ',
      incircle: 'วงกลมแนบใน',
      distance: 'วัดระยะทาง',
      angle: 'วัดมุม',
      angle_given_size: 'สร้างมุมตามขนาด',
      area: 'วัดพื้นที่',
      perimeter: 'วัดเส้นรอบรูป / ความยาวส่วนโค้ง',
      slope: 'วัดความชัน',
      translate: 'เลื่อนขนาน',
      reflect_line: 'สะท้อนเส้น',
      reflect_point: 'สะท้อนจุด',
      rotate: 'หมุน',
      dilate: 'ย่อ/ขยาย',
      slider: 'ตัวเลื่อน (Slider)',
      parabola: 'พาราโบลา',
      ellipse: 'วงรี',
      hyperbola: 'ไฮเพอร์โบลา',
      general_conic: 'ภาคตัดกรวยทั่วไป',
      conic_five_points: 'ภาคตัดกรวย (5 จุด)',
      parabola_four_points: 'พาราโบลา (4 จุด)',
      polar_curve: 'กราฟเชิงขั้ว',
      implicit_curve: 'กราฟโดยนัย F(x,y)=0',
      inequality_region: 'อสมการ/บริเวณ',
      right_angle_marker: 'สัญลักษณ์มุมฉาก',
      equal_length_marker: 'ขีดยาวเท่ากัน',
      equal_angle_marker: 'โค้งมุมเท่ากัน',
      parallel_marker: 'ลูกศรขนาน',
      text: 'ข้อความ/LaTeX',
      comingPhase5: 'พร้อมใช้งานใน Phase 5',
      radiusLabel: 'รัศมี r',
      sidesLabel: 'จำนวนด้าน n',
      ccw: 'ทวนเข็ม (CCW)',
      cw: 'ตามเข็ม (CW)',
      textLabel: 'ข้อความ',
      rotateAngleLabel: 'มุมหมุน (เช่น 45° หรือ theta)',
      dilateFactorLabel: 'อัตราส่วน k (เช่น 2 หรือ k)',
      finishPolygon: 'ปิดรูป',
      cancelStep: 'ยกเลิก',
    },
    hints: {
      select: 'คลิกเลือกหรือลากจุด • ลากพื้นที่ว่างเพื่อเลื่อนกระดาน',
      point: 'คลิกบนกระดานเพื่อวางจุดอิสระใหม่ (Esc เพื่อกลับโหมดเลือก)',
      point_on_object: 'คลิกบนเส้นตรง ส่วนของเส้นตรง รังสี วงกลม หรือขอบรูปหลายเหลี่ยม',
      intersect: 'คลิกเลือกเส้นหรือวงกลม 2 วัตถุเพื่อสร้างจุดตัดแบบพลวัต',
      midpoint: 'คลิกส่วนของเส้นตรง วงกลม วงรี ไฮเพอร์โบลา หรือเลือก 2 จุดเพื่อสร้างจุดกึ่งกลาง / จุดศูนย์กลาง',
      projection: 'เลือกจุดและเส้นอ้างอิงเพื่อหาจุดฉายตั้งฉากบนเส้นตรง',
      line: 'เลือกหรือวาง 2 จุดเพื่อสร้างเส้นตรง',
      segment: 'เลือกหรือวาง 2 จุดเพื่อสร้างส่วนของเส้นตรง',
      segment_given_length: 'เลือกจุดเริ่มต้น แล้วระบุความยาว (ค่าคงที่/ตัวแปร/ส่วนของเส้นตรง)',
      ray: 'เลือกจุดเริ่มต้นและจุดกำหนดทิศทางของรังสี',
      vector: 'เลือกจุดเริ่มต้นและจุดปลายของเวกเตอร์',
      perpendicular: 'เลือกจุดและเส้นอ้างอิงเพื่อสร้างเส้นตั้งฉาก',
      parallel: 'เลือกจุดและเส้นอ้างอิงเพื่อสร้างเส้นขนาน',
      perpendicular_bisector: 'เลือกส่วนของเส้นตรง หรือเลือก 2 จุดเพื่อสร้างเส้นแบ่งครึ่งตั้งฉาก',
      angle_bisector_internal: 'เลือก 3 จุดตามลำดับ (แขน 1 → จุดยอดมุม → แขน 2) สำหรับเส้นแบ่งครึ่งมุมภายใน',
      angle_bisector_external: 'เลือก 3 จุดตามลำดับ (แขน 1 → จุดยอดมุม → แขน 2) สำหรับเส้นแบ่งครึ่งมุมภายนอก',
      circle_center_point: 'เลือกจุดศูนย์กลาง แล้วเลือกจุดบนเส้นรอบวง',
      circle_center_radius: 'กำหนดรัศมีด้านบน แล้วคลิกเลือกจุดศูนย์กลางของวงกลม',
      circle_three_points: 'เลือกหรือวาง 3 จุดที่ไม่เรียงเป็นเส้นตรงเพื่อสร้างวงกลม',
      compass: 'เลือกส่วนของเส้นตรง (หรือ 2 จุด) เพื่อกำหนดรัศมี แล้วคลิกจุดศูนย์กลาง',
      semicircle: 'เลือก 2 จุดปลายเพื่อสร้างครึ่งวงกลม',
      circular_arc: 'เลือกจุดศูนย์กลาง จุดเริ่มต้น และจุดสิ้นสุดเพื่อสร้างส่วนโค้งวงกลม',
      circumcircular_arc: 'เลือก 3 จุดเพื่อสร้างส่วนโค้งผ่านทั้ง 3 จุด',
      circular_sector: 'เลือกจุดศูนย์กลาง จุดเริ่มต้น และจุดสิ้นสุดเพื่อสร้างภาควงกลม',
      circumcircular_sector: 'เลือก 3 จุดเพื่อสร้างภาควงกลมผ่านทั้ง 3 จุด',
      tangent: 'เลือกจุดและวงกลมเพื่อสร้างเส้นสัมผัสและจุดสัมผัสวงกลม',
      triangle: 'เลือกหรือวาง 3 จุดยอดเพื่อสร้างสามเหลี่ยม',
      polygon: 'คลิกวางจุดยอดอย่างน้อย 3 จุด แล้วคลิกจุดแรกหรือกด "ปิดรูป" / Enter',
      regular_polygon: 'กำหนดจำนวนด้าน แล้วเลือก 2 จุดยอดที่อยู่ติดกัน',
      centroid: 'คลิกสามเหลี่ยมหรือเลือก 3 จุดเพื่อสร้างจุดเซนทรอยด์ (G)',
      circumcenter: 'คลิกสามเหลี่ยมหรือเลือก 3 จุดเพื่อสร้างจุดศูนย์กลางวงกลมล้อมรอบ (O)',
      incenter: 'คลิกสามเหลี่ยมหรือเลือก 3 จุดเพื่อสร้างจุดศูนย์กลางวงกลมแนบใน (I)',
      orthocenter: 'คลิกสามเหลี่ยมหรือเลือก 3 จุดเพื่อสร้างจุดตัดส่วนสูง (H)',
      circumcircle: 'คลิกสามเหลี่ยมหรือเลือก 3 จุดเพื่อสร้างวงกลมล้อมรอบ',
      incircle: 'คลิกสามเหลี่ยมหรือเลือก 3 จุดเพื่อสร้างวงกลมแนบใน',
      distance: 'เลือกจุด 2 จุด ส่วนของเส้นตรง หรือจุดกับเส้น เพื่อวัดระยะทางแบบพลวัต',
      angle: 'เลือก 3 จุด (แขน 1 → จุดยอดมุม → แขน 2) เพื่อวัดมุมแบบพลวัต',
      angle_given_size: 'เลือกจุดแขนเริ่มต้น แล้วเลือกจุดยอดมุม เพื่อกำหนดขนาดมุม (องศา/เรเดียน/ตัวแปร/มุมเดิม)',
      area: 'คลิกรูปหลายเหลี่ยม วงกลม หรือภาควงกลมเพื่อวัดพื้นที่แบบพลวัต',
      perimeter: 'คลิกรูปหลายเหลี่ยม วงกลม ส่วนโค้ง หรือภาควงกลมเพื่อวัดเส้นรอบรูปหรือความยาวส่วนโค้ง',
      slope: 'คลิกเส้นตรง ส่วนของเส้นตรง หรือรังสีเพื่อวัดความชัน',
      translate: 'เลือกวัตถุที่จะเลื่อนขนาน แล้วเลือกเวกเตอร์กำหนดทิศทางและระยะ',
      reflect_line: 'เลือกวัตถุที่จะสะท้อน แล้วเลือกเส้นตรงเป็นแกนสะท้อน',
      reflect_point: 'เลือกวัตถุที่จะสะท้อน แล้วเลือกจุดศูนย์กลางการสะท้อน',
      rotate: 'กำหนดมุมหมุนด้านบน แล้วเลือกวัตถุและจุดศูนย์กลางการหมุน',
      dilate: 'กำหนดอัตราส่วน k ด้านบน แล้วเลือกวัตถุและจุดศูนย์กลางการย่อขยาย',
      slider: 'คลิกบนกระดานเพื่อสร้างตัวเลื่อนพารามิเตอร์ (Slider) ใหม่',
      parabola: 'เลือกจุดโฟกัสและเส้นไดเรกตริกซ์เพื่อสร้างพาราโบลา',
      ellipse: 'เลือกจุดโฟกัส 2 จุด แล้วเลือกจุดบนวงรี (หรือจุดที่ 3)',
      hyperbola: 'เลือกจุดโฟกัส 2 จุด แล้วเลือกจุดบนไฮเพอร์โบลา (หรือจุดที่ 3)',
      general_conic: 'ป้อนสมการ Ax²+Bxy+Cy²+Dx+Ey+F=0 ด้านบนแล้วกด "สร้างภาคตัดกรวย"',
      conic_five_points: 'เลือกหรือวางจุด 5 จุดเพื่อสร้างภาคตัดกรวยทั่วไปแบบพลวัต',
      parabola_four_points: 'เลือกหรือวางจุด 4 จุดเพื่อสร้างพาราโบลาเอียงทั่วไปแบบพลวัต (เลือกสาขาได้ในแถบคุณสมบัติ)',
      polar_curve: 'ป้อนสมการ r = f(theta) หรือ r² = g(theta) ด้านบนแล้วกด "สร้างกราฟเชิงขั้ว"',
      implicit_curve: 'ป้อนสมการโดยนัย F(x,y) = 0 ด้านบนแล้วกด "สร้างกราฟโดยนัย"',
      inequality_region: 'ป้อนอสมการ เช่น x^2+y^2<=4 หรือ x^2<=y<=4 ด้านบนแล้วกด "สร้างบริเวณ"',
      right_angle_marker: 'เลือก 3 จุด (แขน 1 → จุดยอดมุมฉาก → แขน 2) เพื่อวางสัญลักษณ์มุมฉาก',
      equal_length_marker: 'คลิกส่วนของเส้นตรงหรือเส้นเพื่อวางขีดแสดงความยาวเท่ากัน',
      equal_angle_marker: 'เลือก 3 จุด (แขน 1 → จุดยอดมุม → แขน 2) เพื่อวางโค้งแสดงมุมเท่ากัน',
      parallel_marker: 'คลิกเส้นตรงหรือส่วนของเส้นตรงเพื่อวางลูกศรแสดงเส้นขนาน',
      text: 'พิมพ์ข้อความหรือสูตร LaTeX ($...$) ด้านบน แล้วคลิกบนกระดานหรือวัตถุ',
      dragging: 'กำลังลากจุด — ปล่อยเมาส์เพื่อบันทึก หรือกด Esc เพื่อยกเลิก',
    },
    kinds: {
      free_point: 'จุดอิสระ',
      point_on_object: 'จุดบนวัตถุ',
      polygon_vertex: 'จุดยอดรูปด้านเท่า',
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
      intersection_point: 'จุดตัด',
      midpoint_two_points: 'จุดกึ่งกลาง',
      midpoint_segment: 'จุดกึ่งกลางส่วนของเส้นตรง',
      perpendicular_line: 'เส้นตั้งฉาก',
      parallel_line: 'เส้นขนาน',
      perpendicular_bisector: 'เส้นแบ่งครึ่งตั้งฉาก',
      angle_bisector: 'เส้นแบ่งครึ่งมุม',
      orthogonal_projection: 'จุดฉายตั้งฉาก',
      tangent_line: 'เส้นสัมผัสวงกลม',
      tangent_point: 'จุดสัมผัสวงกลม',
      triangle_center: 'จุดศูนย์กลางสามเหลี่ยม',
      incircle: 'วงกลมแนบใน',
      circumcircle: 'วงกลมล้อมรอบ',
      numeric_slider: 'ตัวเลื่อน (Slider)',
      numeric_expression: 'นิพจน์ตัวเลข',
      measurement: 'การวัดค่าพลวัต',
      point_expression: 'จุดจากนิพจน์',
      transformed_object: 'วัตถุแปลงเรขาคณิต',
      function_plot: 'กราฟฟังก์ชัน',
      parametric_curve: 'เส้นโค้งพาราเมตริก',
      circular_arc: 'ส่วนโค้งวงกลม',
    circular_sector: 'เซกเตอร์วงกลม',
      conic_parabola: 'พาราโบลา',
      conic_ellipse: 'วงรี',
      conic_hyperbola: 'ไฮเพอร์โบลา',
      general_conic: 'ภาคตัดกรวยทั่วไป',
      conic_five_points: 'ภาคตัดกรวยผ่าน 5 จุด',
      parabola_four_points: 'พาราโบลาผ่าน 4 จุด',
      conic_feature: 'คุณสมบัติภาคตัดกรวย',
      polar_curve: 'เส้นโค้งเชิงขั้ว',
      polar_point: 'จุดบนเส้นโค้งเชิงขั้ว',
      implicit_curve: 'เส้นโค้งโดยนัย',
      inequality_region: 'บริเวณอสมการ',
      numerical_analysis: 'การวิเคราะห์เชิงตัวเลข',
      numerical_tangent: 'เส้นสัมผัส/ตั้งฉากเชิงตัวเลข',
      numerical_intersection: 'จุดตัดเชิงตัวเลข',
      right_angle_marker: 'สัญลักษณ์มุมฉาก',
      equal_length_marker: 'ขีดความยาวเท่ากัน',
      equal_angle_marker: 'โค้งมุมเท่ากัน',
      parallel_marker: 'ลูกศรเส้นขนาน',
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
      parents: 'วัตถุต้นทาง (Parents)',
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
      placeholder: 'พิมพ์คำสั่ง เช่น f(x) = a*x^2 + b*x + c, a = Slider(-5, 5, 0.1), Point(2, f(2))',
      badge: 'Active',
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
    appSubtitle: '2D Dynamic Geometry & Advanced Math',
    phaseBadge: 'Phase 6',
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
      intersect: 'Intersect',
      midpoint: 'Midpoint / Center',
      projection: 'Projection',
      line: 'Line',
      segment: 'Segment',
      segment_given_length: 'Segment (Length)',
      ray: 'Ray',
      vector: 'Vector',
      perpendicular: 'Perpendicular',
      parallel: 'Parallel',
      perpendicular_bisector: 'Perp Bisector',
      angle_bisector_internal: 'Int Bisector',
      angle_bisector_external: 'Ext Bisector',
      circle_center_point: 'Circle (2 pts)',
      circle_center_radius: 'Circle (Radius)',
      circle_three_points: 'Circle (3 pts)',
      compass: 'Compass',
      semicircle: 'Semicircle',
      circular_arc: 'Circular Arc',
      circumcircular_arc: 'Circumcircular Arc',
      circular_sector: 'Circular Sector',
      circumcircular_sector: 'Circumcircular Sector',
      tangent: 'Tangents',
      triangle: 'Triangle',
      polygon: 'Polygon',
      regular_polygon: 'Regular Poly',
      centroid: 'Centroid (G)',
      circumcenter: 'Circumcenter (O)',
      incenter: 'Incenter (I)',
      orthocenter: 'Orthocenter (H)',
      circumcircle: 'Circumcircle',
      incircle: 'Incircle',
      distance: 'Distance',
      angle: 'Angle',
      angle_given_size: 'Angle (Given Size)',
      area: 'Area',
      perimeter: 'Perimeter / Arc Length',
      slope: 'Slope',
      translate: 'Translate',
      reflect_line: 'Reflect Line',
      reflect_point: 'Reflect Point',
      rotate: 'Rotate',
      dilate: 'Dilate',
      slider: 'Slider',
      parabola: 'Parabola',
      ellipse: 'Ellipse',
      hyperbola: 'Hyperbola',
      general_conic: 'General Conic',
      conic_five_points: 'Conic (5 Points)',
      parabola_four_points: 'Parabola (4 Points)',
      polar_curve: 'Polar Curve',
      implicit_curve: 'Implicit Curve',
      inequality_region: 'Inequality Region',
      right_angle_marker: 'Right Angle',
      equal_length_marker: 'Tick Marks',
      equal_angle_marker: 'Angle Arcs',
      parallel_marker: 'Parallel Mark',
      text: 'Text/LaTeX',
      comingPhase5: 'Scheduled for Phase 5',
      radiusLabel: 'Radius r',
      sidesLabel: 'Sides n',
      ccw: 'CCW',
      cw: 'CW',
      textLabel: 'Text',
      rotateAngleLabel: 'Angle (e.g. 45° or theta)',
      dilateFactorLabel: 'Scale k (e.g. 2 or k)',
      finishPolygon: 'Finish',
      cancelStep: 'Cancel',
    },
    hints: {
      select: 'Click or drag points • Drag empty canvas to pan',
      point: 'Click anywhere on the board to place a free point (Esc to cancel)',
      point_on_object: 'Click on a line, segment, ray, circle, or polygon boundary',
      intersect: 'Select two lines or circles to construct their dynamic intersection(s)',
      midpoint: 'Click a segment, circle, ellipse, hyperbola, or 2 points to construct midpoint / center',
      projection: 'Select a point and a reference line for orthogonal projection',
      line: 'Select or place 2 points to construct a line',
      segment: 'Select or place 2 points to construct a segment',
      segment_given_length: 'Select a start point, then specify a dynamic length (number, variable, or segment)',
      ray: 'Select origin point and a direction point for the ray',
      vector: 'Select initial point and terminal point for the vector',
      perpendicular: 'Select a point and a reference line for a perpendicular line',
      parallel: 'Select a point and a reference line for a parallel line',
      perpendicular_bisector: 'Click a segment or select 2 points for the perpendicular bisector',
      angle_bisector_internal: 'Select 3 points (Arm 1 → Vertex → Arm 2) for internal angle bisector',
      angle_bisector_external: 'Select 3 points (Arm 1 → Vertex → Arm 2) for external angle bisector',
      circle_center_point: 'Select center point, then a point on the circumference',
      circle_center_radius: 'Set radius above, then click center point',
      circle_three_points: 'Select or place 3 non-collinear points for the circle',
      compass: 'Select a segment (or 2 points) for radius, then select the center point',
      semicircle: 'Select 2 endpoints to construct a semicircle',
      circular_arc: 'Select center, start point, and end point for a circular arc',
      circumcircular_arc: 'Select 3 points to construct an arc passing through all three',
      circular_sector: 'Select center, start point, and end point for a circular sector',
      circumcircular_sector: 'Select 3 points to construct a circular sector through all three',
      tangent: 'Select a point and a circle to construct tangent lines and tangent points',
      triangle: 'Select or place 3 vertices to construct a triangle',
      polygon: 'Click at least 3 vertices, then click the first vertex or press Finish / Enter',
      regular_polygon: 'Set side count, then select 2 adjacent vertices',
      centroid: 'Click a triangle or 3 points for the Centroid (G)',
      circumcenter: 'Click a triangle or 3 points for the Circumcenter (O)',
      incenter: 'Click a triangle or 3 points for the Incenter (I)',
      orthocenter: 'Click a triangle or 3 points for the Orthocenter (H)',
      circumcircle: 'Click a triangle or 3 points for the Circumcircle',
      incircle: 'Click a triangle or 3 points for the Incircle',
      distance: 'Select 2 points, a segment, or a point and line to measure distance',
      angle: 'Select 3 points (Arm 1 → Vertex → Arm 2) to measure the dynamic angle',
      angle_given_size: 'Select an initial arm point, then vertex, to construct an angle with a given size',
      area: 'Click a polygon, circle, or sector to measure its dynamic area',
      perimeter: 'Click a polygon, circle, arc, or sector to measure its perimeter or arc length',
      slope: 'Click a line, segment, or ray to measure its slope',
      translate: 'Select an object to translate, then select a translation vector',
      reflect_line: 'Select an object to reflect, then select a reflection line',
      reflect_point: 'Select an object to reflect, then select a center point',
      rotate: 'Set rotation angle above, then select object and center point',
      dilate: 'Set scale factor k above, then select object and center point',
      slider: 'Click on the board to create a new numeric slider parameter',
      parabola: 'Select a focus point and a directrix line for the parabola',
      ellipse: 'Select 2 focus points and a point on the ellipse',
      hyperbola: 'Select 2 focus points and a point on the hyperbola',
      general_conic: 'Enter Ax²+Bxy+Cy²+Dx+Ey+F=0 above and click Create Conic',
      conic_five_points: 'Select or place 5 points to construct a dynamic general conic',
      parabola_four_points: 'Select or place 4 points to construct a dynamic rotated parabola (switch branch in Inspector)',
      polar_curve: 'Enter r = f(theta) or r² = g(theta) above and click Create Polar',
      implicit_curve: 'Enter F(x,y) = 0 or LHS = RHS above and click Create Implicit',
      inequality_region: 'Enter inequality e.g. x^2+y^2<=4 or x^2<=y<=4 above and click Create Region',
      right_angle_marker: 'Select 3 points (Arm 1 → Right-Angle Vertex → Arm 2) for a right-angle marker',
      equal_length_marker: 'Click a segment or line to attach equal-length tick marks',
      equal_angle_marker: 'Select 3 points (Arm 1 → Vertex → Arm 2) to attach equal-angle arcs',
      parallel_marker: 'Click a line or segment to attach parallel chevron arrows',
      text: 'Enter text or LaTeX ($...$) above, then click the board or an object',
      dragging: 'Dragging point — release to commit or press Esc to cancel',
    },
    kinds: {
      free_point: 'Free Point',
      point_on_object: 'Point on Object',
      polygon_vertex: 'Regular Poly Vertex',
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
      intersection_point: 'Intersection',
      midpoint_two_points: 'Midpoint',
      midpoint_segment: 'Segment Midpoint',
      perpendicular_line: 'Perpendicular Line',
      parallel_line: 'Parallel Line',
      perpendicular_bisector: 'Perp Bisector',
      angle_bisector: 'Angle Bisector',
      orthogonal_projection: 'Projection',
      tangent_line: 'Tangent Line',
      tangent_point: 'Tangent Point',
      triangle_center: 'Triangle Center',
      incircle: 'Incircle',
      circumcircle: 'Circumcircle',
      numeric_slider: 'Slider',
      numeric_expression: 'Numeric Expression',
      measurement: 'Measurement',
      point_expression: 'Expression Point',
      transformed_object: 'Transformed Object',
      function_plot: 'Function Graph',
      parametric_curve: 'Parametric Curve',
      circular_arc: 'Circular Arc',
    circular_sector: 'Circular Sector',
      conic_parabola: 'Parabola',
      conic_ellipse: 'Ellipse',
      conic_hyperbola: 'Hyperbola',
      general_conic: 'General Conic',
      conic_five_points: 'Conic Through 5 Points',
      parabola_four_points: 'Parabola Through 4 Points',
      conic_feature: 'Conic Feature',
      polar_curve: 'Polar Curve',
      polar_point: 'Polar Point',
      implicit_curve: 'Implicit Curve',
      inequality_region: 'Inequality Region',
      numerical_analysis: 'Numerical Analysis',
      numerical_tangent: 'Numerical Tangent/Normal',
      numerical_intersection: 'Numerical Intersection',
      right_angle_marker: 'Right-Angle Marker',
      equal_length_marker: 'Equal-Length Marker',
      equal_angle_marker: 'Equal-Angle Marker',
      parallel_marker: 'Parallel Marker',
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
      parents: 'Parent Objects',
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
      placeholder: 'Enter command e.g. f(x) = a*x^2 + b*x + c, a = Slider(-5, 5, 0.1), Point(2, f(2))',
      badge: 'Active',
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

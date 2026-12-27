import type { LearningTutorialMeta } from './tutorialTypes';

/**
 * Authoritative bilingual learning tutorials (T1–T8) for ThaiGeo Studio.
 * Standalone content module in Phase A8.3b — not imported by the application entry chunk.
 */
export const LEARNING_TUTORIALS: readonly LearningTutorialMeta[] = [
  // ─── T1: Triangle Centers & the Euler Line ───
  {
    id: 'tutorial-triangle-centers-euler',
    sectionId: 'sec-basic-geometry',
    title: {
      th: 'T1. จุดศูนย์กลางสามเหลี่ยมทั้ง 4 และเส้นออยเลอร์ (O, G, I, H)',
      en: 'T1. Four Triangle Centers & the Euler Line (O, G, I, H)',
    },
    level: 'beginner',
    demoIds: ['demo-triangle-centers', 'demo-euler-line'],
    objectives: [
      {
        th: 'แยกแยะความสัมพันธ์ทางเรขาคณิตของจุดเซนทรอยด์ (G), จุดศูนย์กลางวงกลมล้อมรอบ (O), จุดศูนย์กลางวงกลมแนบใน (I) และจุดออร์โทเซนเตอร์ (H)',
        en: 'Distinguish the geometric definitions of Centroid (G), Circumcenter (O), Incenter (I), and Orthocenter (H).',
      },
      {
        th: 'ตรวจสอบความร่วมเส้นตรงของ O, G, H เอกลักษณ์เวกเตอร์ H − G = 2(G − O) และอัตราส่วน GH = 2·OG ในสามเหลี่ยมไม่ด้านเท่า',
        en: 'Verify the collinearity of O, G, H, the vector identity H − G = 2(G − O), and the ratio GH = 2·OG for non-equilateral triangles.',
      },
      {
        th: 'จำแนกตำแหน่งของ O และ H ในสามเหลี่ยมมุมแหลม มุมฉาก มุมป้าน และกรณีเสื่อมสภาพ',
        en: 'Classify the positions of O and H across acute, right, obtuse, and degenerate triangles.',
      },
    ],
    mathPrerequisites: [
      {
        th: 'สมบัติของเส้นมัธยฐาน เส้นแบ่งครึ่งตั้งฉาก เส้นแบ่งครึ่งมุม และส่วนสูงของรูปสามเหลี่ยม',
        en: 'Properties of triangle medians, perpendicular bisectors, angle bisectors, and altitudes.',
      },
      {
        th: 'รัศมีวงกลมล้อมรอบ R และความสัมพันธ์รัศมีวงกลมแนบใน r = พื้นที่ / ครึ่งเส้นรอบรูป',
        en: 'Circumradius R and the inradius identity r = area / semiperimeter.',
      },
    ],
    toolPrerequisites: [
      {
        th: 'เครื่องมือเลือก/ลาก (Select/Move), จุดอิสระ, รูปสามเหลี่ยม, จุดศูนย์กลางสามเหลี่ยม และแถบ Object Explorer',
        en: 'Select/Move tool, Free Point, Triangle, Triangle Center constructions, and Object Explorer.',
      },
    ],
    constructionSteps: [
      {
        th: 'เปิดตัวอย่าง `demo-triangle-centers` เพื่อสำรวจ G, O, I, H พร้อมวงกลมล้อมรอบและวงกลมแนบใน',
        en: 'Launch `demo-triangle-centers` to inspect G, O, I, H together with the circumcircle and incircle.',
      },
      {
        th: 'เปิดตัวอย่าง `demo-euler-line` เพื่อสังเกตเส้นตรงออยเลอร์ที่เชื่อม O, G, H จากนั้นสร้างการวัดระยะด้วยแถบคำสั่ง `dOG = Distance(O, G)` และ `dGH = Distance(G, H)` เพื่อตรวจสอบความสัมพันธ์ GH = 2·OG',
        en: 'Launch `demo-euler-line` to observe the Euler line through O, G, H, then create live distances via the Command Bar using `dOG = Distance(O, G)` and `dGH = Distance(G, H)` to verify GH = 2·OG.',
      },
    ],
    explorationTasks: [
      {
        th: 'ลากจุดยอดสามเหลี่ยมให้เป็นมุมแหลม มุมฉาก และมุมป้าน แล้วเปรียบเทียบตำแหน่งของ O และ H เทียบกับขอบเขตสามเหลี่ยม',
        en: 'Drag the triangle vertices to form acute, right, and obtuse triangles, comparing where O and H lie relative to the triangle.',
      },
      {
        th: 'ลากจุดยอดให้ใกล้เคียงสามเหลี่ยมด้านเท่าเพื่อสังเกตว่า O, G, H เข้าใกล้กันมาก (ต่างจากกรณีด้านเท่าพอดีที่ O = G = H ซ้อนทับกันจริง) จากนั้นลากให้จุดยอดทั้งสามร่วมเส้นตรงและลากกลับมาเพื่อดูการฟื้นตัว',
        en: 'Drag the vertices near an equilateral triangle to see O, G, H cluster closely (distinct from exact equilateral coincidence O = G = H), then align all three vertices collinearly and drag back to verify recovery.',
      },
    ],
    expectedMathResults: [
      {
        th: 'สำหรับสามเหลี่ยมไม่เสื่อมสภาพ: O, G, H ร่วมเส้นตรงเสมอ และ H − G = 2(G − O) โดยในสามเหลี่ยมไม่ด้านเท่าจะได้ GH = 2·OG (ตรวจสอบจาก `dOG` และ `dGH` ที่สร้างขึ้น)',
        en: 'For any nondegenerate triangle: O, G, H are collinear and H − G = 2(G − O); for non-equilateral triangles, GH = 2·OG (verified via the created `dOG` and `dGH` measurements).',
      },
      {
        th: 'จุดศูนย์กลางวงกลมล้อมรอบ O อยู่ห่างจากจุดยอดทั้งสามเท่ากัน (OA = OB = OC = R) และรัศมีวงกลมแนบในเท่ากับ r = พื้นที่ / ครึ่งเส้นรอบรูป',
        en: 'The circumcenter O is equidistant from all three vertices (OA = OB = OC = R), and the inradius satisfies r = area / semiperimeter.',
      },
      {
        th: 'มุมแหลม: O, H อยู่ภายใน; มุมฉาก: O อยู่ที่จุดกึ่งกลางด้านตรงข้ามมุมฉากและ H อยู่ที่จุดยอดมุมฉาก; มุมป้าน: O, H อยู่ภายนอก; ด้านเท่าพอดี: O = G = H ไม่มีเส้นออยเลอร์หนึ่งเดียว และอัตราส่วน GH/OG ไม่มีนิยาม',
        en: 'Acute: O and H lie inside; right: O is the hypotenuse midpoint and H is the right-angle vertex; obtuse: O and H lie outside; exact equilateral: O = G = H, no unique Euler line exists, and GH/OG is undefined.',
      },
    ],
    expectedObservations: [
      {
        th: 'เมื่อลากจุดยอดอย่างต่อเนื่อง วงกลมล้อมรอบยังคงผ่านจุดยอดทั้งสาม วงกลมแนบในยังคงสัมผัสทั้งสามด้าน และเส้นออยเลอร์ติดตามสามเหลี่ยมแบบพลวัต',
        en: 'As vertices are dragged continuously, the circumcircle stays through all three vertices, the incircle stays tangent to all three sides, and the Euler line tracks the triangle dynamically.',
      },
      {
        th: 'เมื่อจุดยอดทั้งสามร่วมเส้นตรง จุดศูนย์กลางและวงกลมที่เสื่อมสภาพ (เช่น O, I, H และวงกลมล้อมรอบ/แนบใน) จะเปลี่ยนสถานะเป็น `degenerate` ขณะที่วัตถุปลายน้ำที่พึ่งพาจุดเหล่านั้น (เช่น เส้นออยเลอร์) จะเป็น `undefined` ส่วนเซนทรอยด์เชิงพิกัด G ยังคง `defined` ตามพฤติกรรมจริงของตัวประเมินผล',
        en: 'When vertices become collinear, degenerate centers and circles (such as O, I, H, circumcircle, and incircle) report `degenerate` while downstream objects depending on them (such as the Euler line) report `undefined`, whereas the coordinate centroid G remains `defined`.',
      },
    ],
    challengeQuestions: [
      {
        th: 'เหตุใดจุด I จึงไม่จำเป็นต้องอยู่บนเส้นออยเลอร์ ยกเว้นเมื่อสามเหลี่ยมเป็นสามเหลี่ยมหน้าจั่วหรือด้านเท่า',
        en: 'Why does the incenter I generally not lie on the Euler line except for isosceles (and equilateral) triangles?',
      },
      {
        th: 'เมื่อลากให้สามเหลี่ยมเป็นมุมฉาก ระยะระหว่าง O กับ H สัมพันธ์กับความยาวด้านตรงข้ามมุมฉากอย่างไร',
        en: 'In a right triangle, how is the distance between O and H related to the hypotenuse length?',
      },
    ],
    knownLimitations: [
      {
        th: 'ในสามเหลี่ยมด้านเท่าที่ O = G = H เส้นตรงผ่าน O และ H จะไม่มีนิยามเนื่องจากจุดกำหนดซ้อนทับกัน และอัตราส่วน GH/OG ไม่มีนิยาม',
        en: 'In an equilateral triangle where O = G = H, the line through O and H is undefined due to coincident defining points and GH/OG is undefined.',
      },
      {
        th: 'การตรวจสอบความเสื่อมสภาพใช้ค่าความคลาดเคลื่อนเชิงตัวเลขตามมาตราส่วน จึงควรสังเกตสถานะจริงใน Object Explorer เมื่อเข้าใกล้ขอบเขตเสื่อมสภาพ',
        en: 'Degeneracy detection uses scale-aware numerical tolerances; inspect Object Explorer for exact evaluator status near boundary configurations.',
      },
    ],
    dataPreservationNote: {
      th: 'การเปิดตัวอย่างจะแทนที่กระดาน Geometry Studio ปัจจุบัน หากมีงานที่ยังไม่บันทึก หน้าต่าง Unsaved Changes Guard จะให้เลือก บันทึกก่อนเปิด (Save), ทิ้งการแก้ไข (Discard) หรือยกเลิก (Cancel) และควรสำรองไฟล์ `.thaigeo` เป็นระยะ',
      en: 'Launching an example replaces the active Geometry Studio canvas. If you have unsaved edits, the Unsaved Changes Guard lets you Save, Discard, or Cancel; back up important work as `.thaigeo` files.',
    },
    requiresUnsavedGuard: true,
  },

  // ─── T2: Native Arcs, Sectors & Directed/Reflex Angles ───
  {
    id: 'tutorial-arc-sector-angles',
    sectionId: 'sec-advanced-tools',
    title: {
      th: 'T2. ส่วนโค้งวงกลม ภาควงกลม และมุมแบบมีทิศทาง/มุมกลับ',
      en: 'T2. Native Circular Arcs, Sectors & Directed/Reflex Angles',
    },
    level: 'beginner',
    demoIds: ['demo-v13-arc-sector-angles'],
    objectives: [
      {
        th: 'เข้าใจนิยามของ `CircularArc(O, A, B)` และ `CircularSector(O, A, B)` ที่ใช้รัศมี r = OA และใช้รังสี OB กำหนดทิศทางปลายโค้ง',
        en: 'Understand `CircularArc(O, A, B)` and `CircularSector(O, A, B)` where radius r = OA and ray OB defines the terminal direction.',
      },
      {
        th: 'ตรวจสอบสูตรแม่นตรงความยาวส่วนโค้ง L = rθ พื้นที่ภาควงกลม A = ½r²θ และเส้นรอบรูป P = 2r + rθ',
        en: 'Verify exact formulas for arc length L = rθ, sector area A = ½r²θ, and sector perimeter P = 2r + rθ.',
      },
      {
        th: 'แยกแยะมุมย่อย (0°–180°), มุมตรง (180°), มุมกลับ (180°–360°), มุมทวนเข็มแบบมีทิศทาง (mod 2π) และสัญลักษณ์มุมฉากอัตโนมัติ',
        en: 'Distinguish minor angles (0°–180°), straight angles (180°), reflex angles (180°–360°), directed CCW angles (mod 2π), and automatic right-angle markers.',
      },
    ],
    mathPrerequisites: [
      {
        th: 'การวัดมุมเป็นองศาและเรเดียน ความสัมพันธ์ส่วนโค้งวงกลม และพื้นที่ภาควงกลม',
        en: 'Degree and radian angle measures, circular arc length, and circular sector area.',
      },
    ],
    toolPrerequisites: [
      {
        th: 'เครื่องมือส่วนโค้งวงกลม, ครึ่งวงกลม, ภาควงกลม, มุมแบบมีทิศทาง/มุมกลับ และแถบคุณสมบัติ (Properties Inspector)',
        en: 'Circular Arc, Semicircle, Circular Sector, Directed/Reflex Angle tools, and Properties Inspector.',
      },
    ],
    constructionSteps: [
      {
        th: 'เปิดตัวอย่าง `demo-v13-arc-sector-angles` ซึ่งประกอบด้วย O(0,0), A(3,0), B(0,3), ส่วนโค้ง `arc1`, ภาควงกลม `sec1`, ครึ่งวงกลม `semi1` บน P(-5,-2), Q(-2,-2) พร้อมการวัดมุมและความยาว/พื้นที่',
        en: 'Launch `demo-v13-arc-sector-angles`, containing O(0,0), A(3,0), B(0,3), `arc1`, `sec1`, companion semicircle `semi1` on P(-5,-2), Q(-2,-2), and live angle/arc/sector measurements.',
      },
      {
        th: 'สังเกตค่าเริ่มต้นเมื่อ r = 3 และ θ = π/2: มุม `ang_ccw` = 90° (แสดงสี่เหลี่ยมมุมฉากอัตโนมัติ), `ang_reflex` = 270°, L = 3π/2, A = 9π/4, P = 6 + 3π/2 และครึ่งวงกลมยาว 3π/2',
        en: 'Inspect the initial state at r = 3, θ = π/2: `ang_ccw` = 90° (automatic right-angle square active), `ang_reflex` = 270°, L = 3π/2, A = 9π/4, P = 6 + 3π/2, and semicircle length = 3π/2.',
      },
    ],
    explorationTasks: [
      {
        th: 'ลากจุด B ไปที่ (0, -3) เพื่อสังเกตมุมกวาดทวนเข็ม 270° (L = 9π/2, A = 27π/4) และลาก B ออกห่างจาก O (เช่น (0, 5)) เพื่อยืนยันว่า B กำหนดเพียงรังสีปลายโค้งและไม่จำเป็นต้องอยู่บนเส้นโค้งเมื่อ OB ≠ OA',
        en: 'Drag B to (0, -3) to observe a 270° CCW sweep (L = 9π/2, A = 27π/4), and drag B farther from O (e.g., (0, 5)) to confirm B defines only the terminal ray and need not lie on the arc when OB ≠ OA.',
      },
      {
        th: 'ลาก B ผ่านมุม 180° (เช่น (-3, 0)), แนวรังสีเดียวกับ OA (มุม 0°/360°) และลองซ้อน A หรือ B กับ O เพื่อสังเกตการจัดการกรณีเสื่อมสภาพ',
        en: 'Drag B across 180° (e.g., (-3, 0)), onto ray OA (0°/360° normalization), and onto O to observe zero-length arm degeneracy and recovery.',
      },
    ],
    expectedMathResults: [
      {
        th: 'สำหรับ r > 0 และมุมกวาด θ ∈ (0, 2π): L = rθ, A = ½r²θ และ P = 2r + rθ โดยค่าเริ่มต้น r = 3, θ = π/2 ให้ L = 3π/2 ≈ 4.7124, A = 9π/4 ≈ 7.0686, P = 6 + 3π/2 ≈ 10.7124',
        en: 'For r > 0 and sweep θ ∈ (0, 2π): L = rθ, A = ½r²θ, and P = 2r + rθ; initially at r = 3, θ = π/2: L = 3π/2 ≈ 4.7124, A = 9π/4 ≈ 7.0686, P = 6 + 3π/2 ≈ 10.7124.',
      },
      {
        th: 'มุมกลับ (`angle_three_points_reflex`) รายงานขนาดมุมฝั่งใหญ่กว่า (180°–360°) โดยแยกจากมุมกวาดมีเครื่องหมาย (`angleSweep`) ที่ใช้ในการวาดและจากมุมทวนเข็มแบบมีทิศทาง (`angle_three_points_ccw`) ที่ปรับมาตรฐานแบบ modulo 2π',
        en: 'Reflex angle (`angle_three_points_reflex`) reports the larger angular magnitude (180°–360°), distinct from its signed rendering sweep (`angleSweep`) and from the modulo-2π normalized directed CCW angle (`angle_three_points_ccw`).',
      },
    ],
    expectedObservations: [
      {
        th: 'สัญลักษณ์สี่เหลี่ยมมุมฉากปรากฏอัตโนมัติเมื่อ `ang_ccw` เข้าใกล้ 90° ภายในค่าความคลาดเคลื่อน และเปลี่ยนกลับเป็นส่วนโค้งมุมทันทีเมื่อลาก B ออกจากมุมฉาก',
        en: 'The right-angle square appears automatically when `ang_ccw` is within tolerance of 90° and reverts to a circular arc as soon as B moves away from 90°.',
      },
      {
        th: 'ส่วนโค้ง `arc1` และภาควงกลม `sec1` ยังคงมีรัศมีเท่ากับ OA แม้ว่าความยาว OB จะเปลี่ยนไปก็ตาม',
        en: '`arc1` and `sec1` retain radius OA even when the distance OB differs from OA.',
      },
    ],
    challengeQuestions: [
      {
        th: 'หากเพิ่มรัศมี OA เป็นสองเท่าโดยคงมุมกวาด θ เท่าเดิม ความยาวส่วนโค้ง L และพื้นที่ภาควงกลม A เปลี่ยนแปลงเป็นกี่เท่า',
        en: 'If radius OA is doubled while sweep angle θ stays fixed, by what factor do arc length L and sector area A scale?',
      },
      {
        th: 'เมื่อใดที่มุม `ang_ccw` และ `ang_reflex` มีค่าเท่ากันพอดี',
        en: 'For which relative positions of rays OA and OB do `ang_ccw` and `ang_reflex` coincide?',
      },
    ],
    knownLimitations: [
      {
        th: 'เมื่อแขนมุมมีความยาวศูนย์ (A = O หรือ B = O) ตัวประเมินผลกำหนด `arc1`/`sec1` เป็น `degenerate` และการวัดมุมเป็น `undefined`; เมื่อรังสีไม่เป็นศูนย์ซ้อนทับกัน `arc1`/`sec1` เป็น `degenerate`, มุม `ang_ccw` มีค่า `defined` เท่ากับ 0 ส่วนมุมกลับ `ang_reflex` มีขนาด 2π โดยมีมุมกวาดมีเครื่องหมาย `angleSweep = −2π`',
        en: 'For zero-length arms (A = O or B = O), the evaluator marks `arc1`/`sec1` `degenerate` and angle measurements `undefined`; for coincident nonzero rays, `arc1`/`sec1` are `degenerate`, `ang_ccw` is `defined` at 0, and `ang_reflex` has magnitude 2π with signed rendering sweep `angleSweep = −2π`.',
      },
    ],
    dataPreservationNote: {
      th: 'การเปิด `demo-v13-arc-sector-angles` จะแทนที่กระดาน Geometry Studio ปัจจุบัน หากมีงานที่ยังไม่บันทึก หน้าต่าง Unsaved Changes Guard จะให้เลือก Save, Discard หรือ Cancel',
      en: 'Launching `demo-v13-arc-sector-angles` replaces the active Geometry Studio canvas; if unsaved edits exist, the Unsaved Changes Guard lets you Save, Discard, or Cancel.',
    },
    requiresUnsavedGuard: true,
  },

  // ─── T3: Polygon Edge Operations & Boundary Intersections ───
  {
    id: 'tutorial-polygon-edge-ops',
    sectionId: 'sec-advanced-tools',
    title: {
      th: 'T3. การสร้างอ้างอิงด้านรูปหลายเหลี่ยมและจุดตัดขอบเขต',
      en: 'T3. Polygon Edge Constructions & Boundary Intersections',
    },
    level: 'intermediate',
    demoIds: ['demo-v13-polygon-edge-ops'],
    objectives: [
      {
        th: 'แยกแยะความแตกต่างระหว่างเส้นตรงรองรับด้านแบบอนันต์ (Supporting Line), ด้านส่วนของเส้นตรงจำกัด (Finite Edge) และขอบเขตรูปหลายเหลี่ยมทั้งหมด (Boundary)',
        en: 'Distinguish an infinite edge supporting line, a finite polygon edge segment, and the complete polygon boundary.',
      },
      {
        th: 'สร้างจุดกึ่งกลาง เส้นตั้งฉาก ภาพฉายตั้งฉาก และเส้นขนานโดยอ้างอิงด้านรูปหลายเหลี่ยมผ่าน `edgeIndex` โดยตรง',
        en: 'Construct midpoints, perpendiculars, orthogonal projections, and parallel lines directly from polygon edges via `edgeIndex`.',
      },
      {
        th: 'วิเคราะห์จุดตัดระหว่างเส้นตรงกับขอบเขตจริงของรูปหลายเหลี่ยมทั้งรูปนูนและรูปเว้า',
        en: 'Analyze intersections between a line and the finite boundary edges of convex and concave simple polygons.',
      },
    ],
    mathPrerequisites: [
      {
        th: 'ผลคูณเชิงสเกลาร์ (dot product) สำหรับความตั้งฉาก ผลคูณไขว้ (cross product) สำหรับความขนาน และพื้นที่รูปหลายเหลี่ยมแบบง่าย',
        en: 'Dot product for perpendicularity, cross product for parallelism, and area/perimeter of simple polygons.',
      },
    ],
    toolPrerequisites: [
      {
        th: 'เครื่องมือ Polygon, Midpoint, Perpendicular Line, Orthogonal Projection, Parallel Line และ Intersect',
        en: 'Polygon, Midpoint, Perpendicular Line, Orthogonal Projection, Parallel Line, and Intersect tools.',
      },
    ],
    constructionSteps: [
      {
        th: 'เปิดตัวอย่าง `demo-v13-polygon-edge-ops` ซึ่งสร้างรูปสี่เหลี่ยม ABCD (A(-4,-2), B(4,-2), C(2,3), D(-2,2)), จุดกึ่งกลาง M บนด้าน AB, เส้นตั้งฉาก `alt_C` และภาพฉาย H จาก C ลงบนเส้นรองรับ AB, เส้นขนาน `par_E` จาก E(-5,1) ขนานด้าน BC และจุดตัด I1, I2 ของเส้น FG กับขอบเขต ABCD',
        en: 'Launch `demo-v13-polygon-edge-ops`, containing quadrilateral ABCD (A(-4,-2), B(4,-2), C(2,3), D(-2,2)), midpoint M on edge AB, perpendicular `alt_C` and projection H from C onto AB’s supporting line, parallel `par_E` through E(-5,1) to edge BC, and boundary intersections I1, I2 of line FG with ABCD.',
      },
      {
        th: 'ตรวจสอบค่าเริ่มต้น: M = (0,-2), H = (2,-2), พื้นที่ = 27, เส้นรอบรูป = 8 + √29 + √17 + √20 และชุดจุดตัดขอบเขต {(0,-2), (20/9, 22/9)}',
        en: 'Verify the initial values: M = (0,-2), H = (2,-2), area = 27, perimeter = 8 + √29 + √17 + √20, and unordered intersection set {(0,-2), (20/9, 22/9)}.',
      },
    ],
    explorationTasks: [
      {
        th: 'ลากจุด C ไปทางขวาเกินจุด B (เช่น (6, 3)) เพื่อสังเกตว่าภาพฉายตั้งฉาก H เลื่อนออกไปอยู่บนเส้นตรงรองรับด้าน AB นอกช่วงส่วนของเส้นตรงจำกัด AB',
        en: 'Drag C past B (e.g., to (6, 3)) to observe orthogonal projection H moving onto the infinite supporting line of AB outside the finite segment AB.',
      },
      {
        th: 'ลากจุดอิสระ F และ G เพื่อเลื่อนเส้น FG ออกห่างจากรูปหลายเหลี่ยมให้จุดตัด I1, I2 เป็น `undefined` แล้วลาก F และ G กลับมาให้ตัดขอบเขตอีกครั้ง รวมถึงทดลองลากจุดยอดให้เป็นรูปเว้าแบบง่าย',
        en: 'Drag the defining free points F and G to move line FG clear of the polygon so I1 and I2 become `undefined`, then drag F and G back to recover; also drag a vertex inward to test a concave simple polygon.',
      },
    ],
    expectedMathResults: [
      {
        th: 'เวกเตอร์ทิศทางของ `alt_C` ตั้งฉากกับ AB (ผลคูณเชิงสเกลาร์ที่ปรับมาตรฐานแล้ว = 0) และ `par_E` ขนานกับ BC (ผลคูณไขว้ที่ปรับมาตรฐานแล้ว = 0)',
        en: 'Direction of `alt_C` is orthogonal to AB (normalized dot product = 0) and `par_E` is parallel to BC (normalized cross product = 0).',
      },
      {
        th: 'จุดตัดขอบเขตทุกจุดต้องอยู่บนส่วนของเส้นตรงจำกัดของด้านใดด้านหนึ่งของ ABCD (ซึ่งอาจรวมถึงจุดยอดของรูปหลายเหลี่ยมด้วย แต่ไม่รวมจุดตัดบนส่วนต่อขยายนอกด้าน)',
        en: 'Every reported boundary intersection lies on a finite edge segment of ABCD (which may include polygon vertices, but never an external supporting-line extension).',
      },
    ],
    expectedObservations: [
      {
        th: 'ภาพฉายตั้งฉาก H ยังคงนิยามได้แม้จุด C จะอยู่นอกช่วงเหนือด้าน AB เพราะอ้างอิงเส้นตรงรองรับแบบอนันต์',
        en: 'Projection H remains well-defined even when C moves beyond the span of AB because it projects onto the infinite supporting line.',
      },
      {
        th: 'เมื่อเส้น FG ไม่ตัดขอบเขตรูปหลายเหลี่ยม จุดตัดจะหายไปอย่างปลอดภัยโดยไม่เกิดข้อผิดพลาด และกลับมาทันทีเมื่อเส้นตัดขอบเขตใหม่',
        en: 'When line FG misses the polygon boundary, intersection points transition cleanly to `undefined` and recover as soon as FG crosses the boundary again.',
      },
    ],
    challengeQuestions: [
      {
        th: 'เหตุใดเส้นตรงหนึ่งเส้นที่ตัดรูปหลายเหลี่ยมเว้าจึงอาจมีจุดตัดขอบเขตได้มากกว่า 2 จุด และเหตุใดลำดับ `branchIndex` จึงไม่รับประกันความคงที่เมื่อลักษณะการตัดเปลี่ยน',
        en: 'Why can a line intersect a concave polygon boundary in more than two points, and why is `branchIndex` ordering not guaranteed across topology changes?',
      },
      {
        th: 'หากจุดยอด A และ B ของด้าน `edgeIndex: 0` ซ้อนทับกัน สิ่งใดควรเกิดขึ้นกับ `alt_C` และ H',
        en: 'If vertices A and B of edge `edgeIndex: 0` coincide, what happens to `alt_C` and H?',
      },
    ],
    knownLimitations: [
      {
        th: 'ตัวอย่างนี้มีวัตถุจุดตัดถาวร 2 จุด (`I1` สาขา 0 และ `I2` สาขา 1) สำหรับเส้นตรงตัดขอบเขตรูปหลายเหลี่ยมแบบง่าย แม้ในทางคณิตศาสตร์รูปเว้าอาจมีจุดตัดได้มากกว่า 2 จุด ตัวอย่างนี้จะไม่สร้างวัตถุจุดตัดเพิ่มอัตโนมัติ และไม่รับประกันลำดับสาขาเมื่อโทโพโลยีเปลี่ยน',
        en: 'This demo defines two persistent intersection objects (`I1` branchIndex 0 and `I2` branchIndex 1) for line–polygon boundary intersections on simple polygons; although a concave polygon can have more than two intersections mathematically, extra intersection objects are not auto-created and branch ordering is not guaranteed across topology changes.',
      },
      {
        th: 'จุดตัดระหว่างรูปหลายเหลี่ยมกับภาคตัดกรวย (Polygon × Conic) ยังอยู่ในแผนอนาคต `v1.4+`',
        en: 'Polygon × Conic intersections remain deferred to the `v1.4+` roadmap.',
      },
    ],
    dataPreservationNote: {
      th: 'การเปิด `demo-v13-polygon-edge-ops` จะแทนที่กระดาน Geometry Studio ปัจจุบัน หากมีงานที่ยังไม่บันทึก หน้าต่าง Unsaved Changes Guard จะให้เลือก Save, Discard หรือ Cancel',
      en: 'Launching `demo-v13-polygon-edge-ops` replaces the active Geometry Studio canvas; if unsaved edits exist, the Unsaved Changes Guard lets you Save, Discard, or Cancel.',
    },
    requiresUnsavedGuard: true,
  },

  // ─── T4: Parameter Constructions, Compass & Angle with Given Size ───
  {
    id: 'tutorial-parameter-constructions',
    sectionId: 'sec-advanced-tools',
    title: {
      th: 'T4. การสร้างตามพารามิเตอร์ วงเวียนถ่ายโอนรัศมี และมุมตามขนาด',
      en: 'T4. Parameter Constructions, Compass Radius Transfer & Angle with Given Size',
    },
    level: 'intermediate',
    demoIds: ['demo-v13-parameter-constructions'],
    objectives: [
      {
        th: 'สร้างส่วนของเส้นตรงตามความยาวที่ควบคุมด้วยสไลเดอร์ L ผ่านวงกลมช่วยและจุดผูกมัด (`point_on_object`)',
        en: 'Construct a dynamic segment of given length controlled by slider L via an auxiliary circle and constrained endpoint (`point_on_object`).',
      },
      {
        th: 'ใช้วงเวียน (Compass) ถ่ายโอนความยาวจากส่วนของเส้นตรง AB ไปเป็นรัศมีวงกลมพลวัตที่จุดศูนย์กลาง C',
        en: 'Use the Compass pattern to transfer the live length of segment AB as the dynamic radius of a circle centered at C.',
      },
      {
        th: 'สร้างมุมตามขนาดที่กำหนดด้วยนิพจน์เรเดียนชัดเจน `alpha * pi / 180` และเข้าใจคาบมุม 0°/360°',
        en: 'Construct an Angle with Given Size using an explicit radian expression `alpha * pi / 180` and understand 0°/360° periodicity.',
      },
    ],
    mathPrerequisites: [
      {
        th: 'การแปลงองศาเป็นเรเดียน (θ = α·π/180), การหมุนรอบจุดศูนย์กลาง และความคงที่ของระยะทางภายใต้การหมุน',
        en: 'Degree-to-radian conversion (θ = α·π/180), rotation about a center, and distance invariance under rotation.',
      },
    ],
    toolPrerequisites: [
      {
        th: 'สไลเดอร์ตัวเลข (Slider), ส่วนของเส้นตรงตามความยาว, วงเวียน (Compass), มุมตามขนาด และหน้าต่าง `ToolParameterDialog`',
        en: 'Numeric Slider, Segment with Given Length, Compass, Angle with Given Size, and `ToolParameterDialog`.',
      },
    ],
    constructionSteps: [
      {
        th: 'เปิดตัวอย่าง `demo-v13-parameter-constructions` ซึ่งแยก 3 โครงสร้างชัดเจน: (ก) ส่วนของเส้นตรง PQ ความยาว L, (ข) วงกลมวงเวียน `compassC` รัศมีเท่ากับ AB, (ค) มุมตามขนาด U–V–U\' ควบคุมด้วยสไลเดอร์ `alpha` (0°–345°, ขั้นละ 15°, เริ่มต้น 90°)',
        en: 'Launch `demo-v13-parameter-constructions`, presenting three separated constructions: (A) segment PQ of length L, (B) compass circle `compassC` with radius |AB|, and (C) angle U–V–U\' driven by slider `alpha` (0°–345°, step 15°, initial 90°).',
      },
      {
        th: 'ตรวจสอบการเชื่อมโยง DAG ใน Object Explorer: วงกลมช่วยพึ่งพาสไลเดอร์ L, `compassC` พึ่งพาการวัดความยาว `len_AB` และจุดหมุน U\' พึ่งพา U, V และสไลเดอร์ `alpha` ผ่านนิพจน์ `alpha * pi / 180`',
        en: 'Inspect the DAG dependencies in Object Explorer: the auxiliary circle depends on slider L, `compassC` depends on `len_AB`, and rotated point U\' depends on U, V, and `alpha` via `alpha * pi / 180`.',
      },
    ],
    explorationTasks: [
      {
        th: 'ลากสไลเดอร์ L และลองหมุนจุด Q รอบจุด P เพื่อยืนยันว่า |PQ| เท่ากับ L เสมอ',
        en: 'Drag slider L and drag constrained point Q around P to confirm |PQ| always equals L.',
      },
      {
        th: 'ลากจุด A หรือ B เพื่อดูรัศมีของ `compassC` ปรับตามความยาว |AB| แบบเรียลไทม์ จากนั้นลาก A ไปทับ B และแยกออกเพื่อทดสอบการฟื้นตัว',
        en: 'Drag A or B so `compassC` updates its radius live to match |AB|; coincide A with B and separate them to verify degeneracy and recovery.',
      },
      {
        th: 'ปรับสไลเดอร์ `alpha` ที่ 0°, 45°, 90°, 180° และ 210° เพื่อสังเกตระยะ |VU\'| = |VU| และการเปิด/ปิดสัญลักษณ์มุมฉากอัตโนมัติที่ 90°',
        en: 'Set slider `alpha` to 0°, 45°, 90°, 180°, and 210° to verify |VU\'| = |VU| and automatic right-angle marker activation at 90°.',
      },
    ],
    expectedMathResults: [
      {
        th: '|PQ| = L สำหรับทุกค่าสไลเดอร์ L > 0 และรัศมีของ `compassC` เท่ากับ |AB| ทุกตำแหน่งที่ไม่ซ้อนทับ',
        en: '|PQ| = L for every positive slider value L > 0, and `compassC` radius equals |AB| whenever A ≠ B.',
      },
      {
        th: 'การหมุนด้วย `alpha * pi / 180` รักษาระยะ |VU\'| = |VU| เสมอ (ซึ่งมีค่าเริ่มต้นเท่ากับ 3 เมื่อ U=(5,2), V=(2,2) และเปลี่ยนตาม |VU| หากย้าย U หรือ V) โดยมุมทวนเข็ม `ang_alpha` ตรงกับค่า `alpha` (ปรับมาตรฐานแบบ modulo 360°)',
        en: 'Rotation by `alpha * pi / 180` preserves |VU\'| = |VU| (whose initial value is 3 at U=(5,2), V=(2,2), updating with |VU| if U or V moves), and directed CCW angle `ang_alpha` matches `alpha` (normalized modulo 360°).',
      },
    ],
    expectedObservations: [
      {
        th: 'เมื่อ A ซ้อนทับ B (|AB| = 0) วงกลม `compassC` เปลี่ยนเป็น `undefined` โดยไม่บันทึกค่ารัศมีผิดสคีมา และกลับมาทันทีเมื่อแยก A กับ B ออกจากกัน',
        en: 'When A coincides with B (|AB| = 0), `compassC` evaluates safely to `undefined` without persisting an invalid schema radius, and recovers as soon as A and B separate.',
      },
      {
        th: 'สี่เหลี่ยมมุมฉากปรากฏเฉพาะเมื่อ `alpha` = 90° และเปลี่ยนเป็นส่วนโค้งที่ค่ามุมอื่น',
        en: 'The right-angle square renders at `alpha` = 90° and switches to an arc at other angles.',
      },
    ],
    challengeQuestions: [
      {
        th: 'เหตุใดนิพจน์มุมจึงใช้ `alpha * pi / 180` แทนการใช้ตัวแปร `alpha` เปล่าๆ และเหตุใดสไลเดอร์จึงตั้งช่วง 0°–345° แทนที่จะแยกความต่างระหว่าง 0° กับ 360°',
        en: 'Why does the rotation expression use `alpha * pi / 180` explicitly, and why is the slider range 0°–345° given modulo-360° angle normalization?',
      },
      {
        th: 'หากต้องการสร้างรูปสามเหลี่ยมด้านเท่าจากส่วนของเส้นตรง AB โดยใช้วงเวียน จะต้องใช้วงกลมและจุดตัดกี่ชิ้น',
        en: 'How many compass circles and intersection points are needed to construct an equilateral triangle on segment AB?',
      },
    ],
    knownLimitations: [
      {
        th: 'การวัดมุมแบบมีทิศทางปรับมาตรฐานแบบ modulo 360° จึงไม่แยกการหมุนครบรอบ 360° ออกจากทิศทางเริ่มต้น 0° และจำนวนด้าน n แบบสไลเดอร์ของรูปหลายเหลี่ยมด้านเท่าอยู่ในแผน `v1.4+`',
        en: 'Directed angle measurements normalize modulo 360° (not distinguishing a full 360° revolution from 0°), and dynamic slider `n` for Regular Polygons remains deferred to `v1.4+`.',
      },
    ],
    dataPreservationNote: {
      th: 'การเปิด `demo-v13-parameter-constructions` จะแทนที่กระดาน Geometry Studio ปัจจุบัน หากมีงานที่ยังไม่บันทึก หน้าต่าง Unsaved Changes Guard จะให้เลือก Save, Discard หรือ Cancel',
      en: 'Launching `demo-v13-parameter-constructions` replaces the active Geometry Studio canvas; if unsaved edits exist, the Unsaved Changes Guard lets you Save, Discard, or Cancel.',
    },
    requiresUnsavedGuard: true,
  },

  // ─── T5: Rotated Conics & 5-Point Dynamic Conics ───
  {
    id: 'tutorial-rotated-conics-5pt',
    sectionId: 'sec-graphing-calculus',
    title: {
      th: 'T5. ภาคตัดกรวยหมุนเอียง พาราโบลาหมุนเอียง และภาคตัดกรวยผ่าน 5 จุด',
      en: 'T5. Rotated Conics, Rotated Parabolas & 5-Point Dynamic Conics',
    },
    level: 'advanced',
    demoIds: ['demo-a1-dynamic-conic', 'demo-conic-5-points', 'demo-a1-rotated-parabola'],
    objectives: [
      {
        th: 'จำแนกภาคตัดกรวยทั่วไป Ax² + Bxy + Cy² + Dx + Ey + F = 0 ด้วยดิสคริมิแนนต์ Δ = B² − 4AC ร่วมกับเงื่อนไขความไม่เสื่อมสภาพ',
        en: 'Classify general conics Ax² + Bxy + Cy² + Dx + Ey + F = 0 using discriminant Δ = B² − 4AC together with the nondegeneracy condition.',
      },
      {
        th: 'แยกแยะคู่เส้นขนานเสื่อมสภาพที่ |k| = 2 ในตระกูล x² + kxy + y² = 4 ออกจากพาราโบลาหมุนเอียงแท้จริง',
        en: 'Distinguish degenerate parallel-line pairs at |k| = 2 in x² + kxy + y² = 4 from a genuine nondegenerate rotated parabola.',
      },
      {
        th: 'สำรวจการสร้างภาคตัดกรวยผ่านจุดอิสระ 5 จุด (`ConicThrough5`) ที่ปรับมาตรฐานพิกัดแบบ Hartley และตรวจสอบเรซิดวลแบบคำนึงถึงมาตราส่วน',
        en: 'Explore 5-point dynamic conics (`ConicThrough5`) using Hartley coordinate normalization and scale-aware residual verification.',
      },
    ],
    mathPrerequisites: [
      {
        th: 'สมการกำลังสองสองตัวแปร การหมุนแกนพิกัด ดิสคริมิแนนต์ และเมทริกซ์ภาคตัดกรวย 3×3',
        en: 'Bivariate quadratic equations, axis rotation, discriminant analysis, and the 3×3 conic matrix.',
      },
    ],
    toolPrerequisites: [
      {
        th: 'แถบ Conic Analysis ใน Properties Inspector, สไลเดอร์ตัวเลข และเครื่องมือ ConicThrough5',
        en: 'Conic Analysis section in Properties Inspector, Numeric Slider, and the ConicThrough5 tool.',
      },
    ],
    constructionSteps: [
      {
        th: 'เปิด `demo-a1-dynamic-conic` เพื่อสำรวจตระกูล x² + kxy + y² = 4 ที่ควบคุมด้วยสไลเดอร์ k',
        en: 'Launch `demo-a1-dynamic-conic` to explore the slider-driven family x² + kxy + y² = 4.',
      },
      {
        th: 'เปิด `demo-a1-rotated-parabola` เพื่อศึกษาพาราโบลาหมุนเอียงที่ไม่เสื่อมสภาพพร้อมโฟกัสและเส้นไดเรกตริกซ์',
        en: 'Launch `demo-a1-rotated-parabola` to inspect a genuine nondegenerate rotated parabola with its focus and directrix.',
      },
      {
        th: 'เปิด `demo-conic-5-points` เพื่อลากจุดอิสระทั้ง 5 จุดและสังเกตการเปลี่ยนชนิดภาคตัดกรวยแบบพลวัต',
        en: 'Launch `demo-conic-5-points` to drag the 5 defining points and observe smooth conic-type transitions.',
      },
    ],
    explorationTasks: [
      {
        th: 'ใน `demo-a1-dynamic-conic` ลากสไลเดอร์ k ผ่าน 0 (วงกลม), |k| < 2 (วงรี), k = ±2 (คู่เส้นขนานเสื่อมสภาพ: (x+y)² = 4 และ (x−y)² = 4) และ |k| > 2 (ไฮเพอร์โบลา)',
        en: 'In `demo-a1-dynamic-conic`, drag k through 0 (circle), |k| < 2 (ellipse), k = ±2 (degenerate parallel lines: (x+y)² = 4 and (x−y)² = 4), and |k| > 2 (hyperbola).',
      },
      {
        th: 'ใน `demo-conic-5-points` ลากจุดหนึ่งให้ข้ามรอยต่อวงรี–ไฮเพอร์โบลา และทดลองเรียงจุดตั้งแต่ 3 จุดขึ้นไปให้อยู่บนเส้นตรงเดียวกันเพื่อสังเกตกรณีเสื่อมสภาพ',
        en: 'In `demo-conic-5-points`, drag one point across the ellipse–hyperbola transition, then align 3 or more points collinearly to inspect degenerate handling.',
      },
    ],
    expectedMathResults: [
      {
        th: 'สำหรับ x² + kxy + y² = 4: |k| < 2 เป็นวงรี (k = 0 เป็นวงกลม), |k| = 2 เป็นคู่เส้นขนานเสื่อมสภาพ (ไม่ใช่พาราโบลา เพราะดีเทอร์มิแนนต์ของเมทริกซ์ 3×3 เป็นศูนย์), และ |k| > 2 เป็นไฮเพอร์โบลา',
        en: 'For x² + kxy + y² = 4: |k| < 2 is an ellipse (k = 0 is a circle), |k| = 2 is a degenerate pair of parallel lines (not a parabola, because the 3×3 conic matrix determinant vanishes), and |k| > 2 is a hyperbola.',
      },
      {
        th: 'ดิสคริมิแนนต์ Δ = B² − 4AC เพียงอย่างเดียวไม่พอสำหรับจำแนกภาคตัดกรวยทุกกรณี ต้องตรวจสอบเงื่อนไขความไม่เสื่อมสภาพและเงื่อนไขการมีโลคัสจำนวนจริง (real locus) ควบคู่กัน โดย `demo-a1-rotated-parabola` แสดงพาราโบลาแท้ที่มี Δ = 0 และไม่เสื่อมสภาพ',
        en: 'The discriminant Δ = B² − 4AC alone cannot classify all general conics; both nondegeneracy and real-locus conditions must be checked, as illustrated by the genuine parabola in `demo-a1-rotated-parabola`.',
      },
      {
        th: 'ภาคตัดกรวยผ่าน 5 จุดในตำแหน่งทั่วไปผ่านทุกจุดด้วยเรซิดวลที่ปรับมาตรฐานตามขนาดสัมประสิทธิ์และพิกัดแล้วใกล้ศูนย์',
        en: 'For 5 points in general position, the fitted conic satisfies each defining point with near-zero scale-normalized residual.',
      },
    ],
    expectedObservations: [
      {
        th: 'Properties Inspector อัปเดตการจำแนกชนิด แกนหลัก และจุดสำคัญแบบเรียลไทม์เมื่อลากสไลเดอร์หรือจุดกำหนด สำหรับกรณีเสื่อมสภาพ (เช่น |k| = 2) การแสดงผลและรายการคุณลักษณะที่พร้อมใช้งานในเอนจินอาจแตกต่างจากภาคตัดกรวยปกติที่มีแกน/โฟกัสครบถ้วน',
        en: 'Properties Inspector updates conic classification, principal axes, and key features in real time as sliders or points move; at degenerate states (such as |k| = 2), engine visualization and available `ConicFeature` outputs differ from nondegenerate conics.',
      },
      {
        th: 'เมื่อจุดกำหนดซ้อนทับกัน ร่วมเส้นตรง หรือมีเงื่อนไขเชิงตัวเลขไม่ดี ระบบจัดการอย่างปลอดภัยโดยไม่ค้างและไม่เกิดค่า NaN',
        en: 'Coincident, collinear, ill-conditioned, or non-unique 5-point configurations are handled safely without crashes or NaN corruption.',
      },
    ],
    challengeQuestions: [
      {
        th: 'เหตุใดที่ k = 2 สมการ x² + 2xy + y² = 4 จึงมี Δ = 0 แต่ไม่เป็นพาราโบลา',
        en: 'Why does x² + 2xy + y² = 4 have Δ = 0 at k = 2 yet fail to be a parabola?',
      },
      {
        th: 'เหตุใดการตรวจสอบความแม่นยำของภาคตัดกรวยผ่าน 5 จุดจึงต้องใช้เรซิดวลที่ปรับมาตรฐานตามขนาดสัมประสิทธิ์แทนการเทียบค่าดิบคงที่',
        en: 'Why must 5-point conic accuracy use coefficient-normalized residuals rather than an unnormalized raw residual threshold?',
      },
    ],
    knownLimitations: [
      {
        th: 'การจัดตำแหน่งจุดที่เกือบร่วมเส้นตรงหรือมีเงื่อนไขเชิงตัวเลขไม่ดีอาจทำให้ภาคตัดกรวยไวต่อการขยับเล็กน้อย และกรณีพาราโบลา 4 จุด (`ParabolaThrough4`) อาจสลับดัชนีสาขาเมื่อแกนหมุนข้าม 0/π',
        en: 'Nearly collinear or ill-conditioned 5-point configurations are numerically sensitive; 4-point rotated parabolas (`ParabolaThrough4`) may swap branch indices when axes cross 0/π (disclosed via warnings).',
      },
    ],
    dataPreservationNote: {
      th: 'การเปิดตัวอย่างภาคตัดกรวยแต่ละรายการจะแทนที่กระดาน Geometry Studio ปัจจุบัน หากมีงานที่ยังไม่บันทึก หน้าต่าง Unsaved Changes Guard จะให้เลือก Save, Discard หรือ Cancel',
      en: 'Launching any conic demo replaces the active Geometry Studio canvas; if unsaved edits exist, the Unsaved Changes Guard lets you Save, Discard, or Cancel.',
    },
    requiresUnsavedGuard: true,
  },

  // ─── T6: Polar Curves, Implicit Curves & 2D Inequality Regions ───
  {
    id: 'tutorial-polar-implicit-regions',
    sectionId: 'sec-graphing-calculus',
    title: {
      th: 'T6. กราฟเชิงขั้ว สมการโดยนัย และอาณาบริเวณอสมการ 2 มิติ',
      en: 'T6. Polar Curves, Implicit Curves & 2D Inequality Regions',
    },
    level: 'intermediate',
    demoIds: ['demo-a2-slider-rose', 'demo-a3-cassini', 'demo-a4-slider-annulus'],
    objectives: [
      {
        th: 'สำรวจกราฟกลีบกุหลาบเชิงขั้ว r = a·cos(nθ) พร้อมจำนวนกลีบสำหรับจำนวนเต็มบวก n ที่เป็นคี่และคู่',
        en: 'Explore polar rose curves r = a·cos(nθ) and petal counts for odd vs. even positive integers n.',
      },
      {
        th: 'สังเกตการเปลี่ยนแปลงโทโพโลยีของวงรีคาสสินี (Cassini Ovals) เมื่อเทียบ b < a, b = a และ b > a',
        en: 'Observe the topological bifurcation of Cassini ovals across b < a, b = a, and b > a.',
      },
      {
        th: 'เข้าใจขอบเขตกำลังสองของรัศมีในอสมการวงแหวน a ≤ x² + y² ≤ b และพื้นที่แม่นตรง π(b − a)',
        en: 'Understand squared-radius bounds in the annulus inequality a ≤ x² + y² ≤ b and its exact area π(b − a).',
      },
    ],
    mathPrerequisites: [
      {
        th: 'พิกัดเชิงขั้ว (r, θ), เซตระดับ F(x, y) = 0 และพื้นที่วงกลม/วงแหวนในระนาบ 2 มิติ',
        en: 'Polar coordinates (r, θ), implicit level sets F(x, y) = 0, and planar disk/annulus area.',
      },
    ],
    toolPrerequisites: [
      {
        th: 'แถบ Polar Curve, Implicit Curve (ระดับคุณภาพ draft/standard/high) และ Inequality Region ใน Properties Inspector',
        en: 'Polar Curve, Implicit Curve (draft/standard/high quality), and Inequality Region sections in Properties Inspector.',
      },
    ],
    constructionSteps: [
      {
        th: 'เปิด `demo-a2-slider-rose` เพื่อสำรวจกราฟกลีบกุหลาบ r = a·cos(nθ) ที่ควบคุมด้วยสไลเดอร์ a และ n พร้อมจุด `PolarPoint` ที่ตรึงมุม θ = π/6',
        en: 'Launch `demo-a2-slider-rose` to explore r = a·cos(nθ) controlled by sliders a and n, together with its `PolarPoint` fixed at θ = π/6.',
      },
      {
        th: 'เปิด `demo-a3-cassini` เพื่อศึกษาการแยก/รวมวงของวงรีคาสสินีผ่านสไลเดอร์ b',
        en: 'Launch `demo-a3-cassini` to inspect Cassini oval bifurcation via slider b.',
      },
      {
        th: 'เปิด `demo-a4-slider-annulus` เพื่อศึกษาอาณาบริเวณวงแหวน a ≤ x² + y² ≤ b ที่ควบคุมด้วยสไลเดอร์ a และ b และสร้างการวัดพื้นที่เชิงตัวเลขผ่านแถบคำสั่งด้วย `RegionArea(R_dyn)`',
        en: 'Launch `demo-a4-slider-annulus` to study the slider-driven annulus a ≤ x² + y² ≤ b, and explicitly create a numerical area measurement via the Command Bar using `RegionArea(R_dyn)`.',
      },
    ],
    explorationTasks: [
      {
        th: 'ใน `demo-a2-slider-rose` ปรับสไลเดอร์ n เป็นจำนวนเต็มบวกคี่ (3, 5) และคู่ (2, 4) โดยให้ a ≠ 0 แล้วนับจำนวนกลีบ พร้อมสังเกตตำแหน่งจุด `PolarPoint` ที่มุม θ = π/6',
        en: 'In `demo-a2-slider-rose`, set slider n to odd (3, 5) and even (2, 4) positive integers with a ≠ 0, count the petals, and observe the `PolarPoint` at θ = π/6.',
      },
      {
        th: 'ใน `demo-a3-cassini` ลากสไลเดอร์ b ให้ผ่านค่า a (b < a สองวงแยกกัน, b = a เลมนิสเคตเชื่อมที่จุดกำเนิด, b > a หนึ่งวงเชื่อมต่อกัน)',
        en: 'In `demo-a3-cassini`, drag slider b across a (b < a: two loops; b = a: lemniscate pinch; b > a: one connected loop).',
      },
      {
        th: 'ใน `demo-a4-slider-annulus` ปรับสไลเดอร์ a, b (ซึ่งเป็นกำลังสองของรัศมี ไม่ใช่รัศมีโดยตรง) รันคำสั่ง `RegionArea(R_dyn)` เพื่อเทียบค่าประมาณกับ π(b − a) เมื่อวงแหวนอยู่ในมุมมองครบถ้วน และทดลองตั้ง a > b เพื่อดูสถานะอาณาบริเวณว่างอย่างปลอดภัย',
        en: 'In `demo-a4-slider-annulus`, vary sliders a and b (squared-radius bounds, not radii), run `RegionArea(R_dyn)` to compare the estimate against π(b − a) when fully contained in the viewport, and test a > b to observe a safe empty region.',
      },
    ],
    expectedMathResults: [
      {
        th: 'สำหรับ r = a·cos(nθ) เมื่อ a ≠ 0 และ n เป็นจำนวนเต็มบวก: n คี่ให้ n กลีบ (ครบรอบใน [0, π]), n คู่ให้ 2n กลีบ (ครบรอบใน [0, 2π])',
        en: 'For r = a·cos(nθ) with nonzero a and positive integer n: odd n yields n petals (closed on [0, π]), while even n yields 2n petals (closed on [0, 2π]).',
      },
      {
        th: 'วงรีคาสสินี (a, b > 0): b < a มี 2 วงแยกกัน, b = a เป็นรอยต่อเลมนิสเคต, b > a รวมเป็น 1 วงเชื่อมต่อกัน',
        en: 'Cassini ovals (a, b > 0): b < a yields two loops, b = a is the lemniscate transition, and b > a forms one connected loop.',
      },
      {
        th: 'วงแหวน a ≤ x² + y² ≤ b เมื่อ 0 ≤ a < b มีรัศมีใน √a และรัศมีนอก √b ดังนั้นพื้นที่แม่นตรงทางคณิตศาสตร์เท่ากับ π(b − a)',
        en: 'The annulus a ≤ x² + y² ≤ b for 0 ≤ a < b has inner radius √a and outer radius √b, giving exact mathematical area π(b − a).',
      },
    ],
    expectedObservations: [
      {
        th: 'จุด `PolarPoint` (ที่มุมคงที่ θ = π/6) อัปเดตรัศมีตามเส้นโค้งกุหลาบแบบพลวัตเมื่อปรับสไลเดอร์ a หรือ n',
        en: 'The `PolarPoint` (fixed at θ = π/6) updates its radius dynamically on the rose curve as sliders a or n change.',
      },
      {
        th: 'เมื่อสร้าง `RegionArea(R_dyn)` และจัดให้อาณาบริเวณวงแหวนอยู่ในกรอบมุมมองครบถ้วน ค่าประมาณเชิงตัวเลขจะใกล้เคียง π(b − a) และแสดงอาณาบริเวณว่างโดยไม่เกิดข้อผิดพลาดเมื่อ a > b',
        en: 'After creating `RegionArea(R_dyn)` with the annulus fully contained in the viewport, the numerical estimate approaches π(b − a), and setting a > b renders an empty region cleanly without errors.',
      },
    ],
    challengeQuestions: [
      {
        th: 'เหตุใดสูตรพื้นที่ของ a ≤ x² + y² ≤ b จึงเป็น π(b − a) แทนที่จะเป็น π(b² − a²)',
        en: 'Why is the exact area of a ≤ x² + y² ≤ b equal to π(b − a) rather than π(b² − a²)?',
      },
      {
        th: 'เหตุใดที่จุดเชื่อม b = a ของวงรีคาสสินี ความละเอียดของกริด Marching Squares จึงส่งผลต่อความคมชัดบริเวณจุดกำเนิด',
        en: 'Why does Marching Squares grid resolution affect visual sharpness near the origin pinch at b = a?',
      },
    ],
    knownLimitations: [
      {
        th: 'ขั้นตอนวิธี Marching Squares เป็นการประมาณเส้นชั้นความสูงเชิงตัวเลข จึงมีข้อจำกัดใกล้จุดเอกฐานและไม่สามารถสกัดจุดโดดเดี่ยวที่ไม่เปลี่ยนเครื่องหมาย (เช่น x² + y² = 0) ได้',
        en: 'Marching Squares is a numerical contour approximation with finite-grid sensitivity near singularities and cannot extract non-sign-changing isolated zero sets (e.g., x² + y² = 0).',
      },
      {
        th: 'การประมาณพื้นที่อาณาบริเวณ (`RegionArea`) ขึ้นกับขอบเขตมุมมองและงบประมาณการแบ่งเซลล์',
        en: 'Numerical region area (`RegionArea`) depends on viewport containment and finite cell-subdivision budgets.',
      },
    ],
    dataPreservationNote: {
      th: 'การเปิดแต่ละตัวอย่างในบทเรียนนี้จะแทนที่กระดาน Geometry Studio ปัจจุบัน หากมีงานที่ยังไม่บันทึก หน้าต่าง Unsaved Changes Guard จะให้เลือก Save, Discard หรือ Cancel',
      en: 'Each demo launch in this tutorial replaces the active Geometry Studio canvas; if unsaved edits exist, the Unsaved Changes Guard lets you Save, Discard, or Cancel.',
    },
    requiresUnsavedGuard: true,
  },

  // ─── T7: Numerical Calculus, Tangents & Area Under Curves ───
  {
    id: 'tutorial-numerical-calculus',
    sectionId: 'sec-graphing-calculus',
    title: {
      th: 'T7. แคลคูลัสเชิงตัวเลข เส้นสัมผัส–เส้นตั้งฉาก และปริพันธ์จำกัดเขต',
      en: 'T7. Numerical Calculus, Tangents/Normals & Definite Integrals',
    },
    level: 'advanced',
    demoIds: ['demo-a5-definite-integral', 'demo-a5-tangent-normal', 'demo-a5-slider-integral'],
    objectives: [
      {
        th: 'เปรียบเทียบค่าประมาณเชิงตัวเลขของ ∫₀³ (½x²) dx (ค่าแม่นตรง 4.5) ระหว่างวิธี midpoint, trapezoid, simpson และ adaptive_simpson',
        en: 'Compare numerical approximations of ∫₀³ (½x²) dx (exact value 4.5) across midpoint, trapezoid, simpson, and adaptive_simpson.',
      },
      {
        th: 'วิเคราะห์เส้นสัมผัสและเส้นตั้งฉากของ f(x) = 0.5x² − 1 (อนุพันธ์ f\'(x) = x) รวมถึงกรณีเส้นตั้งฉากเป็นแนวดิ่งที่ x₀ = 0',
        en: 'Analyze tangent and normal lines to f(x) = 0.5x² − 1 (derivative f\'(x) = x), including the vertical normal at x₀ = 0.',
      },
      {
        th: 'สังเกตทฤษฎีบทหลักมูลของแคลคูลัส ∫₀ᵇ sin(x) dx = 1 − cos(b) และแยกแยะปริพันธ์มีเครื่องหมายออกจากพื้นที่เรขาคณิตไม่ติดลบ',
        en: 'Observe the Fundamental Theorem of Calculus ∫₀ᵇ sin(x) dx = 1 − cos(b) and distinguish signed integrals from unsigned geometric area.',
      },
    ],
    mathPrerequisites: [
      {
        th: 'อนุพันธ์ เส้นสัมผัส เส้นตั้งฉาก ผลบวกรีมันน์ กฎสี่เหลี่ยมคางหมู/ซิมป์สัน และทฤษฎีบทหลักมูลของแคลคูลัส',
        en: 'Derivatives, tangent/normal lines, Riemann sums, trapezoid/Simpson quadrature, and the Fundamental Theorem of Calculus.',
      },
    ],
    toolPrerequisites: [
      {
        th: 'แถบ Numerical Method Inspector, สไลเดอร์ตัวเลข และแถบ Object Explorer',
        en: 'Numerical Method Inspector, Numeric Slider, and Object Explorer.',
      },
    ],
    constructionSteps: [
      {
        th: 'เปิด `demo-a5-definite-integral` ซึ่งใช้ฟังก์ชัน f(x) = 0.5x² บนช่วง [0, 3] ด้วยวิธีสี่เหลี่ยมคางหมู (12 ช่วงย่อย ให้ค่าประมาณ 4.515625 เทียบกับค่าแม่นตรง 4.5)',
        en: 'Launch `demo-a5-definite-integral`, which integrates f(x) = 0.5x² over [0, 3] via composite trapezoid with 12 subdivisions (4.515625 vs. exact 4.5).',
      },
      {
        th: 'เปิด `demo-a5-tangent-normal` เพื่อสำรวจเส้นสัมผัสและเส้นตั้งฉากของ f(x) = 0.5x² − 1 ที่จุด x₀',
        en: 'Launch `demo-a5-tangent-normal` to inspect the tangent and normal lines of f(x) = 0.5x² − 1 at x₀.',
      },
      {
        th: 'เปิด `demo-a5-slider-integral` เพื่อสำรวจปริพันธ์พลวัต ∫₀ᵇ sin(x) dx ที่ควบคุมด้วยสไลเดอร์ b (ช่วงกำหนด 0.5–6.28, ขั้นละ 0.25)',
        en: 'Launch `demo-a5-slider-integral` to explore the slider-driven integral ∫₀ᵇ sin(x) dx (slider b configured with range 0.5–6.28, step 0.25).',
      },
    ],
    explorationTasks: [
      {
        th: 'ใน `demo-a5-definite-integral` เปลี่ยนจำนวนช่วงย่อย n หรือสลับวิธีเป็น `simpson` / `adaptive_simpson` แล้วสังเกตการลู่เข้าสู่ค่าแม่นตรง 4.5',
        en: 'In `demo-a5-definite-integral`, vary subinterval count n or switch to `simpson` / `adaptive_simpson` and observe convergence to the exact value 4.5.',
      },
      {
        th: 'ใน `demo-a5-tangent-normal` ลากสไลเดอร์ x₀ ผ่าน 0 เพื่อสังเกตว่าเส้นสัมผัสอยู่ในแนวนอน (ความชัน 0) และเส้นตั้งฉากเป็นเส้นตรงแนวดิ่ง x = 0 (ไม่ใช้การหารด้วยศูนย์เพื่อหาความชันจำกัด)',
        en: 'In `demo-a5-tangent-normal`, drag x₀ through 0 to observe the horizontal tangent (slope 0) and vertical normal line x = 0 (without computing a finite normal slope via division by zero).',
      },
      {
        th: 'ใน `demo-a5-slider-integral` ลากสไลเดอร์ b ผ่าน π (≈ 3.14, ปริพันธ์ ≈ 2) ไปจนถึงปลายบนของสไลเดอร์ที่ลากถึงได้ตามขั้น 0.25 (เช่น 6.25 ใกล้ 2π ซึ่งปริพันธ์มีเครื่องหมายเข้าใกล้ 0 เนื่องจากพื้นที่บวกและลบหักล้างกัน)',
        en: 'In `demo-a5-slider-integral`, drag b past π (≈ 3.14, integral ≈ 2) up to the upper end reachable in 0.25 steps (e.g., 6.25 near 2π, where the signed integral approaches 0 as positive and negative lobes cancel).',
      },
    ],
    expectedMathResults: [
      {
        th: '∫₀³ (0.5x²) dx = [x³/6]₀³ = 4.5 และกฎสี่เหลี่ยมคางหมูแบบประกอบ n = 12 ให้ค่าประมาณ 4.515625 พอดี',
        en: '∫₀³ (0.5x²) dx = [x³/6]₀³ = 4.5, and composite trapezoid with n = 12 gives exactly 4.515625.',
      },
      {
        th: 'สำหรับ f(x) = 0.5x² − 1: f\'(x₀) = x₀; ที่ x₀ ≠ 0 ความชันเส้นตั้งฉากคือ −1/x₀ ส่วนที่ x₀ = 0 เส้นตั้งฉากคือเส้นแนวดิ่ง x = 0',
        en: 'For f(x) = 0.5x² − 1: f\'(x₀) = x₀; for x₀ ≠ 0 normal slope is −1/x₀, while at x₀ = 0 the normal is the vertical line x = 0.',
      },
      {
        th: '∫₀ᵇ sin(x) dx = 1 − cos(b) ซึ่งเป็นปริพันธ์มีเครื่องหมาย (ต่างจากพื้นที่เรขาคณิต ∫₀ᵇ |sin(x)| dx ที่ไม่ลดลงเมื่อ b > π)',
        en: '∫₀ᵇ sin(x) dx = 1 − cos(b) is a signed integral, contrasting with unsigned geometric area ∫₀ᵇ |sin(x)| dx which never decreases for b > π.',
      },
    ],
    expectedObservations: [
      {
        th: 'กฎซิมป์สันให้ความแม่นยำตรงกับ 4.5 สำหรับพหุนามดีกรี 2 ภายใต้เงื่อนไขจำนวนช่วงย่อยที่เหมาะสม (เช่น n เป็นเลขคู่) และความละเอียดเลขทศนิยมลอยตัว ขณะที่กฎสี่เหลี่ยมคางหมูมีค่าคลาดเคลื่อนบวกเล็กน้อยเพราะ f(x) = 0.5x² โค้งเว้าขึ้น',
        en: 'Simpson’s rule achieves mathematical exactness (4.5) for a degree-2 polynomial subject to valid subdivision conditions (even n) and floating-point precision, whereas trapezoid overestimates slightly because f(x) = 0.5x² is concave upward.',
      },
      {
        th: 'เส้นสัมผัสและเส้นตั้งฉากตั้งฉากกันตลอดการลากสไลเดอร์ x₀ รวมทั้งที่จุดต่ำสุด x₀ = 0',
        en: 'Tangent and normal lines remain perpendicular across the entire x₀ range, including at the vertex x₀ = 0.',
      },
    ],
    challengeQuestions: [
      {
        th: 'เหตุใดเมื่อ b เข้าใกล้ 2π (เช่น b = 6.25) ปริพันธ์มีเครื่องหมาย ∫₀ᵇ sin(x) dx จึงเข้าใกล้ 0 แต่พื้นที่เรขาคณิตระหว่างกราฟกับแกน x เข้าใกล้ 4',
        en: 'Why does the signed integral ∫₀ᵇ sin(x) dx approach 0 near 2π (e.g., b = 6.25) while the geometric area between the curve and the x-axis approaches 4?',
      },
      {
        th: 'เหตุใดการเพิ่มจำนวนช่วงย่อย n ของกฎสี่เหลี่ยมคางหมูเป็น 2 เท่าจึงลดความคลาดเคลื่อนลงประมาณ 4 เท่า',
        en: 'Why does doubling the trapezoid subinterval count n reduce the approximation error by roughly a factor of 4?',
      },
    ],
    knownLimitations: [
      {
        th: 'การคำนวณทั้งหมดในหมวดนี้เป็นการประมาณเชิงตัวเลขภายใต้งบประมาณจำกัด ไม่ใช่ระบบพีชคณิตเชิงสัญลักษณ์ (CAS) และสไลเดอร์ b ใน `demo-a5-slider-integral` ตั้งค่า max = 6.28 ด้วยขั้น 0.25 (การลากตามขั้นจะหยุดที่ 6.25 ใกล้ 2π ไม่ถึง 6.28 หรือ 2π พอดี)',
        en: 'All calculus computations here are finite-budget numerical approximations rather than symbolic CAS; slider b in `demo-a5-slider-integral` is configured with max = 6.28 and step = 0.25 (dragging in 0.25 steps reaches 6.25 near 2π rather than 6.28 or exact 2π).',
      },
    ],
    dataPreservationNote: {
      th: 'การเปิดตัวอย่างแคลคูลัสแต่ละรายการจะแทนที่กระดาน Geometry Studio ปัจจุบัน หากมีงานที่ยังไม่บันทึก หน้าต่าง Unsaved Changes Guard จะให้เลือก Save, Discard หรือ Cancel',
      en: 'Launching each calculus demo replaces the active Geometry Studio canvas; if unsaved edits exist, the Unsaved Changes Guard lets you Save, Discard, or Cancel.',
    },
    requiresUnsavedGuard: true,
  },

  // ─── T8: Teaching Workflow, Lesson Decks, GeoGebra Import & Academic Export ───
  {
    id: 'tutorial-lesson-deck-export',
    sectionId: 'sec-lesson-deck',
    title: {
      th: 'T8. เวิร์กโฟลว์การสอน: Lesson Deck, การนำเข้า .ggb และการส่งออกภาพวิชาการ',
      en: 'T8. Teaching Workflow: Lesson Decks, GeoGebra Import & Academic Export',
    },
    level: 'beginner',
    demoIds: [],
    objectives: [
      {
        th: 'สร้างสื่อการสอนแบบหลายสไลด์ใน Lesson Deck Studio โดยยังคงปกป้องงานใน Geometry Studio อย่างแยกส่วน',
        en: 'Create multi-slide interactive lessons in Lesson Deck Studio while preserving Geometry Studio work independently.',
      },
      {
        th: 'นำเข้าไฟล์ GeoGebra (`.ggb`) ที่ผู้ใช้เตรียมไว้เองอย่างปลอดภัย และตั้งค่ามุมมองนำเสนอหน้าชั้นเรียน (`Auto Fit`, `Saved View`, `Uniform Scale`)',
        en: 'Safely import user-provided compatible `.ggb` files and configure Classroom Presentation View Consistency (`Auto Fit`, `Saved View`, `Uniform Scale`).',
      },
      {
        th: 'เลือกไฟล์บันทึก (`.thaigeo`, `.thaigeodeck`) และรูปแบบการส่งออกวิชาการ (SVG, PNG, Hybrid Publication PDF, TikZ/XeLaTeX) ให้เหมาะกับเอกสารปลายทาง',
        en: 'Choose appropriate save formats (`.thaigeo`, `.thaigeodeck`) and academic export targets (SVG, PNG, Hybrid Publication PDF, TikZ/XeLaTeX).',
      },
    ],
    mathPrerequisites: [
      {
        th: 'ไม่จำเป็นต้องมีพื้นฐานคณิตศาสตร์ขั้นสูง เหมาะสำหรับครูและผู้สอนที่เตรียมสื่อการสอนและเอกสารวิชาการ',
        en: 'No advanced mathematics prerequisites; tailored for teachers and lecturers preparing classroom lessons and publication figures.',
      },
    ],
    toolPrerequisites: [
      {
        th: 'Workspace Switcher, เมนู Save/Save As, แถบสไลด์แนวนอน (Filmstrip), Presentation Mode, GeoGebra Import และหน้าต่าง Export Figure',
        en: 'Workspace Switcher, Save/Save As menu, Horizontal Filmstrip, Presentation Mode, GeoGebra Import, and Export Figure modal.',
      },
    ],
    constructionSteps: [
      {
        th: 'บันทึกงานเดิมใน Geometry Studio (`.thaigeo` หรือ Local Library) ก่อนสร้างโครงสร้างตัวอย่างง่ายๆ เช่น สามเหลี่ยมพร้อมป้ายชื่อหรือวงกลม',
        en: 'Save any existing Geometry Studio work (`.thaigeo` or Local Library) before building a simple synthetic construction such as a triangle or circle.',
      },
      {
        th: 'สลับไปยัง Lesson Deck Studio เพิ่มและจัดเรียงสไลด์บนแถบ Filmstrip และนำเข้าไฟล์ `.ggb` ที่รองรับของคุณเองหากต้องการเพิ่มสไลด์แบบชุด (Batch Import)',
        en: 'Switch to Lesson Deck Studio, add and reorder slides on the horizontal Filmstrip, and optionally import your own compatible `.ggb` files via single or Batch Import.',
      },
      {
        th: 'ทดสอบ Presentation Mode ด้วยตัวเลือก `Auto Fit`, `Saved View` หรือ `Uniform Scale` จากนั้นออกจาก Presentation Mode ก่อนบันทึกเป็น `.thaigeodeck` และส่งออกภาพ: ใน Geometry Studio ใช้ Header → Export Figure ส่วนใน Lesson Deck Studio ใช้ Filmstrip → Export Current Slide หรือ Export Entire Deck',
        en: 'Test Presentation Mode with `Auto Fit`, `Saved View`, or `Uniform Scale`, exit Presentation Mode, save as `.thaigeodeck`, and export using Header → Export Figure (in Geometry Studio) or Filmstrip → Export Current Slide / Export Entire Deck (in Lesson Deck Studio).',
      },
    ],
    explorationTasks: [
      {
        th: 'ทดลองสลับระหว่าง Geometry Studio และ Lesson Deck Studio เพื่อตรวจสอบว่าสถานะของทั้งสองพื้นที่ทำงานแยกออกจากกันอย่างปลอดภัย',
        en: 'Switch back and forth between Geometry Studio and Lesson Deck Studio to confirm both workspaces preserve their state independently.',
      },
      {
        th: 'เปรียบเทียบตัวอย่างผลลัพธ์ระหว่าง SVG, Hybrid Publication PDF (เวกเตอร์ 100% + ป้ายภาษาไทย/LaTeX 300 DPI) และ TikZ/XeLaTeX (สำหรับ PDF เวกเตอร์ที่ค้นหาข้อความภาษาไทยและ LaTeX ได้)',
        en: 'Compare export trade-offs among SVG, Hybrid Publication PDF (100% vector geometry + 300 DPI Thai/LaTeX labels), and TikZ/XeLaTeX (for fully searchable vector Thai + LaTeX PDFs).',
      },
    ],
    expectedMathResults: [
      {
        th: 'ตารางกริดคาร์ทีเซียนยังคงสัดส่วนสี่เหลี่ยมจัตุรัส 1:1 (`gridStepX === gridStepY`) ทั้งบนหน้าจอ โหมดนำเสนอ และภาพที่ส่งออก',
        en: 'The Cartesian grid preserves a strict 1:1 square aspect ratio (`gridStepX === gridStepY`) across canvas, Presentation Mode, and academic exports.',
      },
      {
        th: 'ไฟล์ `.thaigeo` และ `.thaigeodeck` ที่บันทึกแล้วสามารถเปิดกลับมาแก้ไขเชิงพลวัตได้ครบถ้วนโดยไม่แข็งตัวเป็นพิกัดคงที่',
        en: 'Saved `.thaigeo` and `.thaigeodeck` files reopen as live dynamic constructions rather than frozen static coordinates.',
      },
    ],
    expectedObservations: [
      {
        th: 'แถบ Filmstrip แสดงภาพย่อสดของแต่ละสไลด์ และภาพย่อจะถูกสร้างใหม่ในเครื่องเมื่อเปิดไฟล์ `.thaigeodeck` เพื่อความปลอดภัย',
        en: 'The Filmstrip displays live slide thumbnails, and thumbnails are regenerated locally on `.thaigeodeck` import for security.',
      },
      {
        th: 'หน้าต่าง Export แสดงคำเตือนล่วงหน้าอย่างตรงไปตรงมาหากเลือก Pure Vector ASCII PDF กับงานที่มีป้ายภาษาไทยหรือ LaTeX',
        en: 'The Export dialog displays explicit pre-export warnings when Pure Vector ASCII PDF is selected on figures containing Thai or LaTeX labels.',
      },
    ],
    challengeQuestions: [
      {
        th: 'เมื่อใดควรเลือกส่งออกเป็น Hybrid Publication PDF เทียบกับ TikZ/PGFPlots (Standalone XeLaTeX)',
        en: 'When should you choose Hybrid Publication PDF versus TikZ/PGFPlots (Standalone XeLaTeX)?',
      },
      {
        th: 'เหตุใดจึงควรสำรองไฟล์ `.thaigeo` และ `.thaigeodeck` ลงดิสก์นอกเหนือจากการเก็บไว้ใน Local Library (IndexedDB)',
        en: 'Why should you back up `.thaigeo` and `.thaigeodeck` files to disk in addition to storing them in the browser Local Library (IndexedDB)?',
      },
    ],
    knownLimitations: [
      {
        th: 'การนำเข้า `.ggb` ไม่รองรับ GeoGebra scripts, JavaScript, custom macros, 3D, spreadsheets, CAS, Locus หรือคำสั่งที่ไม่อยู่ในรายการรองรับ โดยระบบจะแจ้งรายงานการข้ามอย่างชัดเจน',
        en: 'GeoGebra `.ggb` import excludes GeoGebra scripts, JavaScript, custom macros, 3D objects, spreadsheets, CAS, Locus, and unsupported commands, reporting all omissions explicitly.',
      },
      {
        th: 'Pure Vector ASCII PDF ใช้ฟอนต์ Helvetica มาตรฐานและจะข้ามป้ายภาษาไทย/LaTeX; หากต้องการข้อความภาษาไทยและ LaTeX ให้ใช้ Hybrid Publication PDF หรือ TikZ/XeLaTeX',
        en: 'Pure Vector ASCII PDF uses built-in Helvetica and omits Thai/LaTeX labels; use Hybrid Publication PDF or TikZ/XeLaTeX for Thai and math typography.',
      },
    ],
    dataPreservationNote: {
      th: 'บทเรียนนี้เป็นคู่มือเวิร์กโฟลว์ที่ไม่มีปุ่มเปิดตัวอย่างอัตโนมัติ (`requiresUnsavedGuard: false`) แต่การเปิดไฟล์ `.thaigeo`, `.thaigeodeck` หรือการนำเข้า `.ggb` ยังคงอยู่ภายใต้กฎความปลอดภัยและการแจ้งเตือนงานที่ยังไม่บันทึกตามปกติ กรุณาบันทึกงานเดิมลงเครื่องก่อนทดลองนำเข้าหรือสร้างชุดสไลด์ใหม่',
      en: 'This workflow-only tutorial has no automatic demo-launch action (`requiresUnsavedGuard: false`), which never bypasses normal file-opening or workspace safety rules. Save existing `.thaigeo`/`.thaigeodeck` work before opening files or importing `.ggb` materials.',
    },
    requiresUnsavedGuard: false,
  },
];

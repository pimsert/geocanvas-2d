export type AcademicStylePresetId =
  | 'default'
  | 'textbook_bw'
  | 'research_paper'
  | 'classroom'
  | 'worksheet'
  | 'custom';

export interface AcademicStylePreset {
  id: AcademicStylePresetId;
  labelTh: string;
  labelEn: string;
  monochrome: boolean;
  backgroundColor: string;
  pointFill: string;
  pointStroke: string;
  lineStroke: string;
  auxiliaryStroke: string;
  auxiliaryDash: 0 | 1 | 2 | 3;
  fillOpacityScale: number;
  strokeWidthScale: number;
  pointSizeScale: number;
  fontSizeScale: number;
  axisColor: string;
  gridColor: string;
  labelColor: string;
  fontFamily: string;
}

export const ACADEMIC_STYLE_PRESETS: Record<AcademicStylePresetId, AcademicStylePreset> = {
  default: {
    id: 'default',
    labelTh: 'สีมาตรฐาน (Default Color)',
    labelEn: 'Default Color',
    monochrome: false,
    backgroundColor: '#ffffff',
    pointFill: '#4f46e5',
    pointStroke: '#ffffff',
    lineStroke: '#2563eb',
    auxiliaryStroke: '#64748b',
    auxiliaryDash: 2,
    fillOpacityScale: 1,
    strokeWidthScale: 1,
    pointSizeScale: 1,
    fontSizeScale: 1,
    axisColor: '#64748b',
    gridColor: '#e2e8f0',
    labelColor: '#0f172a',
    fontFamily: '"Sarabun", "Noto Sans Thai", system-ui, sans-serif',
  },
  textbook_bw: {
    id: 'textbook_bw',
    labelTh: 'ตำราเรียนขาว-ดำ (B&W Textbook)',
    labelEn: 'Black-and-White Textbook',
    monochrome: true,
    backgroundColor: '#ffffff',
    pointFill: '#111827',
    pointStroke: '#ffffff',
    lineStroke: '#111827',
    auxiliaryStroke: '#4b5563',
    auxiliaryDash: 2,
    fillOpacityScale: 0.4,
    strokeWidthScale: 1.0,
    pointSizeScale: 0.95,
    fontSizeScale: 1.0,
    axisColor: '#374151',
    gridColor: '#d1d5db',
    labelColor: '#000000',
    fontFamily: '"Sarabun", "Times New Roman", serif',
  },
  research_paper: {
    id: 'research_paper',
    labelTh: 'บทความวิจัย (Research Paper)',
    labelEn: 'Research Paper',
    monochrome: true,
    backgroundColor: '#ffffff',
    pointFill: '#000000',
    pointStroke: '#ffffff',
    lineStroke: '#000000',
    auxiliaryStroke: '#525252',
    auxiliaryDash: 1,
    fillOpacityScale: 0.25,
    strokeWidthScale: 0.85,
    pointSizeScale: 0.85,
    fontSizeScale: 0.95,
    axisColor: '#262626',
    gridColor: '#e5e5e5',
    labelColor: '#000000',
    fontFamily: '"Latin Modern Roman", "Sarabun", serif',
  },
  classroom: {
    id: 'classroom',
    labelTh: 'นำเสนอหน้าชั้นเรียน (Classroom)',
    labelEn: 'Classroom Presentation',
    monochrome: false,
    backgroundColor: '#ffffff',
    pointFill: '#4338ca',
    pointStroke: '#ffffff',
    lineStroke: '#1d4ed8',
    auxiliaryStroke: '#64748b',
    auxiliaryDash: 2,
    fillOpacityScale: 1.15,
    strokeWidthScale: 1.45,
    pointSizeScale: 1.35,
    fontSizeScale: 1.35,
    axisColor: '#334155',
    gridColor: '#cbd5e1',
    labelColor: '#0f172a',
    fontFamily: '"Sarabun", "Noto Sans Thai", sans-serif',
  },
  worksheet: {
    id: 'worksheet',
    labelTh: 'ใบงาน / ข้อสอบ (Examination Worksheet)',
    labelEn: 'Examination Worksheet',
    monochrome: true,
    backgroundColor: '#ffffff',
    pointFill: '#111827',
    pointStroke: '#ffffff',
    lineStroke: '#111827',
    auxiliaryStroke: '#6b7280',
    auxiliaryDash: 2,
    fillOpacityScale: 0.15,
    strokeWidthScale: 0.95,
    pointSizeScale: 0.9,
    fontSizeScale: 1.05,
    axisColor: '#1f2937',
    gridColor: '#e5e7eb',
    labelColor: '#000000',
    fontFamily: '"Sarabun", "TH Sarabun New", sans-serif',
  },
  custom: {
    id: 'custom',
    labelTh: 'กำหนดเอง (Custom)',
    labelEn: 'Custom Style',
    monochrome: false,
    backgroundColor: '#ffffff',
    pointFill: '#4f46e5',
    pointStroke: '#ffffff',
    lineStroke: '#2563eb',
    auxiliaryStroke: '#64748b',
    auxiliaryDash: 2,
    fillOpacityScale: 1,
    strokeWidthScale: 1,
    pointSizeScale: 1,
    fontSizeScale: 1,
    axisColor: '#64748b',
    gridColor: '#e2e8f0',
    labelColor: '#0f172a',
    fontFamily: '"Sarabun", "Noto Sans Thai", system-ui, sans-serif',
  },
};

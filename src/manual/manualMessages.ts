import type { Locale } from '../i18n/messages';

export interface ManualUIMessages {
  dialogTitle: string;
  tabManual: string;
  tabQuickHelp: string;
  closeLabel: string;
  manualLanguageLabel: string;
  langTh: string;
  langEn: string;
  searchLabel: string;
  searchPlaceholder: string;
  clearSearch: string;
  searchResultsHeading: (count: number) => string;
  searchNoResults: string;
  tocHeading: string;
  tocToggleShow: string;
  tocToggleHide: string;
  prevSection: string;
  nextSection: string;
  loading: string;
  loadErrorTitle: string;
  loadErrorBody: string;
  retry: string;
  invalidMathLabel: string;
  unsafeLinkBlocked: string;
  quickShortcutsTitle: string;
  quickCommandsTitle: string;
  quickExportTitle: string;
  quickExportBody: string;
  aboutBuiltWith: string;
}

export const MANUAL_MESSAGES: Record<Locale, ManualUIMessages> = {
  th: {
    dialogTitle: 'คู่มือการใช้งานออนไลน์ & คีย์ลัด',
    tabManual: 'คู่มือการใช้งาน',
    tabQuickHelp: 'คู่มือลัด & คีย์ลัด',
    closeLabel: 'ปิดหน้าต่างคู่มือ',
    manualLanguageLabel: 'ภาษาของคู่มือ',
    langTh: 'ไทย',
    langEn: 'EN',
    searchLabel: 'ค้นหาในคู่มือ',
    searchPlaceholder: 'ค้นหาหัวข้อ เครื่องมือ คำสั่ง หรือคีย์ลัด...',
    clearSearch: 'ล้างคำค้นหา',
    searchResultsHeading: (count) => `พบ ${count} หัวข้อที่ตรงกัน`,
    searchNoResults: 'ไม่พบเนื้อหาที่ตรงกับคำค้นหานี้ ลองใช้คำสำคัญอื่น',
    tocHeading: 'สารบัญ (13 หัวข้อ)',
    tocToggleShow: 'แสดงสารบัญ',
    tocToggleHide: 'ซ่อนสารบัญ',
    prevSection: 'หัวข้อก่อนหน้า',
    nextSection: 'หัวข้อถัดไป',
    loading: 'กำลังโหลดคู่มือการใช้งาน...',
    loadErrorTitle: 'ไม่สามารถโหลดคู่มือได้',
    loadErrorBody: 'เกิดข้อผิดพลาดระหว่างโหลดเนื้อหาคู่มือ กระดานเรขาคณิตของคุณยังปลอดภัยและใช้งานต่อได้ตามปกติ',
    retry: 'ลองใหม่อีกครั้ง',
    invalidMathLabel: 'สูตรคณิตศาสตร์ไม่รองรับ',
    unsafeLinkBlocked: 'ลิงก์ไม่ปลอดภัยถูกบล็อก',
    quickShortcutsTitle: 'คีย์ลัดหลัก (Keyboard Shortcuts)',
    quickCommandsTitle: 'ตัวอย่างคำสั่งคณิตศาสตร์ (Command Bar)',
    quickExportTitle: 'การส่งออกภาพวิชาการ (Academic Export)',
    quickExportBody:
      'ใช้ SVG/PNG (300–600 DPI) สำหรับเอกสารทั่วไป, Hybrid Publication PDF เมื่อมีป้ายภาษาไทย/LaTeX และ TikZ/XeLaTeX สำหรับเอกสารวิชาการระดับตีพิมพ์',
    aboutBuiltWith: 'พัฒนาอิสระด้วย React, TypeScript, JSXGraph, KaTeX, MathJax, Dexie และ jsPDF',
  },
  en: {
    dialogTitle: 'Online User Manual & Quick Help',
    tabManual: 'Online Manual',
    tabQuickHelp: 'Quick Help & Shortcuts',
    closeLabel: 'Close help dialog',
    manualLanguageLabel: 'Manual language',
    langTh: 'ไทย',
    langEn: 'EN',
    searchLabel: 'Search manual',
    searchPlaceholder: 'Search topics, tools, commands, or shortcuts...',
    clearSearch: 'Clear search',
    searchResultsHeading: (count) => `${count} matching ${count === 1 ? 'section' : 'sections'} found`,
    searchNoResults: 'No matching manual content found. Try another keyword.',
    tocHeading: 'Table of Contents (13 Sections)',
    tocToggleShow: 'Show contents',
    tocToggleHide: 'Hide contents',
    prevSection: 'Previous section',
    nextSection: 'Next section',
    loading: 'Loading user manual...',
    loadErrorTitle: 'Unable to load manual',
    loadErrorBody: 'An error occurred while loading the manual content. Your geometry workspace remains safe and unaffected.',
    retry: 'Retry',
    invalidMathLabel: 'Unsupported math expression',
    unsafeLinkBlocked: 'Unsafe link blocked',
    quickShortcutsTitle: 'Keyboard Shortcuts',
    quickCommandsTitle: 'Command Bar Examples',
    quickExportTitle: 'Academic Export Tips',
    quickExportBody:
      'Use SVG/PNG (300–600 DPI) for general documents, Hybrid Publication PDF when Thai/LaTeX labels are present, and TikZ/XeLaTeX for publication-grade papers.',
    aboutBuiltWith: 'Independently built with React, TypeScript, JSXGraph, KaTeX, MathJax, Dexie & jsPDF.',
  },
};

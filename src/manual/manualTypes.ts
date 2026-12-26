export type ManualLocale = 'th' | 'en';

export const CANONICAL_SECTION_IDS = [
  'sec-getting-started',
  'sec-workspaces',
  'sec-basic-geometry',
  'sec-advanced-tools',
  'sec-labels-selection',
  'sec-graphing-calculus',
  'sec-lesson-deck',
  'sec-presentation',
  'sec-geogebra-import',
  'sec-save-recovery',
  'sec-academic-export',
  'sec-shortcuts-gestures',
  'sec-limitations-faq',
] as const;

export type CanonicalSectionId = (typeof CANONICAL_SECTION_IDS)[number];

export type ManualDiagnosticCode =
  | 'unsupported_html'
  | 'invalid_anchor'
  | 'duplicate_anchor'
  | 'missing_section'
  | 'unsafe_link'
  | 'invalid_math'
  | 'unsupported_syntax';

export interface ManualDiagnostic {
  code: ManualDiagnosticCode;
  line: number;
  message: string;
  raw?: string;
}

export type ResolvedManualHref =
  | { kind: 'section'; sectionId: string }
  | { kind: 'switch_locale'; locale: ManualLocale }
  | { kind: 'external'; url: string }
  | { kind: 'rejected'; reason: string };

export type ManualInline =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: ManualInline[] }
  | { type: 'em'; children: ManualInline[] }
  | { type: 'code'; value: string }
  | { type: 'math_inline'; latex: string; valid: boolean; error?: string }
  | { type: 'link'; label: ManualInline[]; href: ResolvedManualHref; rawHref: string };

export interface ManualListItem {
  content: ManualInline[];
  nestedLists: ManualListBlock[];
}

export interface ManualListBlock {
  type: 'list';
  ordered: boolean;
  items: ManualListItem[];
}

export type ManualBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string; children: ManualInline[] }
  | { type: 'paragraph'; children: ManualInline[] }
  | { type: 'blockquote'; children: ManualInline[] }
  | ManualListBlock
  | { type: 'code_block'; language: string; code: string }
  | { type: 'table'; headers: ManualInline[][]; rows: ManualInline[][][] }
  | { type: 'hr' }
  | { type: 'math_block'; latex: string; valid: boolean; error?: string };

export interface ManualSection {
  id: string;
  title: string;
  headingLevel: 2;
  blocks: ManualBlock[];
  subheadings: string[];
}

export interface ManualDocument {
  locale: ManualLocale;
  title: string;
  introBlocks: ManualBlock[];
  sections: ManualSection[];
  diagnostics: ManualDiagnostic[];
}

export interface ManualValidationReport {
  ok: boolean;
  errors: string[];
  diagnostics: ManualDiagnostic[];
}

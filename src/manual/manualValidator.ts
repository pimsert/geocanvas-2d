import {
  CANONICAL_SECTION_IDS,
  type ManualDocument,
  type ManualValidationReport,
} from './manualTypes';

export function validateManualDocument(doc: ManualDocument): ManualValidationReport {
  const errors: string[] = [];

  const actualIds = doc.sections.map((s) => s.id);
  const expectedIds = [...CANONICAL_SECTION_IDS];

  for (const id of expectedIds) {
    if (!actualIds.includes(id)) {
      errors.push(`[${doc.locale}] Missing canonical section "${id}".`);
    }
  }

  for (const id of actualIds) {
    if (!expectedIds.includes(id as (typeof CANONICAL_SECTION_IDS)[number])) {
      errors.push(`[${doc.locale}] Unexpected non-canonical section ID "${id}".`);
    }
  }

  if (actualIds.length === expectedIds.length) {
    for (let i = 0; i < expectedIds.length; i++) {
      if (actualIds[i] !== expectedIds[i]) {
        errors.push(
          `[${doc.locale}] Section order mismatch at index ${i}: expected "${expectedIds[i]}", found "${actualIds[i]}".`
        );
      }
    }
  }

  for (const section of doc.sections) {
    if (section.blocks.length === 0) {
      errors.push(`[${doc.locale}] Section "${section.id}" has no rendered content blocks.`);
    }
  }

  for (const diag of doc.diagnostics) {
    errors.push(`[${doc.locale}] Line ${diag.line} (${diag.code}): ${diag.message}`);
  }

  return {
    ok: errors.length === 0,
    errors,
    diagnostics: doc.diagnostics,
  };
}

export function validateManualParity(
  thDoc: ManualDocument,
  enDoc: ManualDocument
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const thVal = validateManualDocument(thDoc);
  const enVal = validateManualDocument(enDoc);
  errors.push(...thVal.errors, ...enVal.errors);

  if (thDoc.sections.length !== enDoc.sections.length) {
    errors.push(
      `Section count mismatch: TH=${thDoc.sections.length}, EN=${enDoc.sections.length}.`
    );
  } else {
    for (let i = 0; i < thDoc.sections.length; i++) {
      const thSec = thDoc.sections[i]!;
      const enSec = enDoc.sections[i]!;
      if (thSec.id !== enSec.id) {
        errors.push(`Section ID mismatch at index ${i}: TH="${thSec.id}", EN="${enSec.id}".`);
      }
      if (thSec.subheadings.length !== enSec.subheadings.length) {
        errors.push(
          `Subheading count mismatch in "${thSec.id}": TH=${thSec.subheadings.length}, EN=${enSec.subheadings.length}.`
        );
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

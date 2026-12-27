import { DEMO_PROJECTS, type DemoProject } from '../examples/demos';
import { CANONICAL_SECTION_IDS } from './manualTypes';
import type {
  BilingualText,
  LearningTutorialMeta,
  TutorialValidationIssue,
  TutorialValidationReport,
} from './tutorialTypes';

const VALID_LEVELS = new Set<LearningTutorialMeta['level']>([
  'beginner',
  'intermediate',
  'advanced',
]);

const VALID_SECTION_IDS = new Set<string>(CANONICAL_SECTION_IDS);

function checkBilingualText(
  tutorialId: string,
  field: string,
  value: BilingualText | undefined,
  issues: TutorialValidationIssue[]
): void {
  if (!value || typeof value.th !== 'string' || value.th.trim().length === 0) {
    issues.push({ tutorialId, field: `${field}.th`, message: 'Thai text must be non-empty.' });
  }
  if (!value || typeof value.en !== 'string' || value.en.trim().length === 0) {
    issues.push({ tutorialId, field: `${field}.en`, message: 'English text must be non-empty.' });
  }
}

function checkBilingualList(
  tutorialId: string,
  field: string,
  list: readonly BilingualText[] | undefined,
  issues: TutorialValidationIssue[]
): void {
  if (!Array.isArray(list) || list.length === 0) {
    issues.push({ tutorialId, field, message: 'List must contain at least one bilingual item.' });
    return;
  }
  list.forEach((item, index) => {
    checkBilingualText(tutorialId, `${field}[${index}]`, item, issues);
  });
}

export function validateLearningTutorials(
  tutorials: readonly LearningTutorialMeta[],
  demos: readonly DemoProject[] = DEMO_PROJECTS
): TutorialValidationReport {
  const issues: TutorialValidationIssue[] = [];
  const demoIds = new Set(demos.map((d) => d.id));
  const seenTutorialIds = new Set<string>();

  if (tutorials.length !== 8) {
    issues.push({
      tutorialId: '<catalog>',
      field: 'length',
      message: `Expected exactly 8 tutorials, found ${tutorials.length}.`,
    });
  }

  for (const tutorial of tutorials) {
    const tid = tutorial.id || '<missing-id>';

    if (!tutorial.id || !/^tutorial-[a-z0-9-]+$/.test(tutorial.id)) {
      issues.push({
        tutorialId: tid,
        field: 'id',
        message: 'Tutorial ID must match /^tutorial-[a-z0-9-]+$/.',
      });
    } else if (seenTutorialIds.has(tutorial.id)) {
      issues.push({
        tutorialId: tid,
        field: 'id',
        message: `Duplicate tutorial ID "${tutorial.id}".`,
      });
    } else {
      seenTutorialIds.add(tutorial.id);
    }

    if (!VALID_SECTION_IDS.has(tutorial.sectionId)) {
      issues.push({
        tutorialId: tid,
        field: 'sectionId',
        message: `Invalid canonical sectionId "${tutorial.sectionId}".`,
      });
    }

    if (!VALID_LEVELS.has(tutorial.level)) {
      issues.push({
        tutorialId: tid,
        field: 'level',
        message: `Invalid tutorial level "${String(tutorial.level)}".`,
      });
    }

    const seenDemoRefs = new Set<string>();
    for (const demoId of tutorial.demoIds) {
      if (!demoIds.has(demoId)) {
        issues.push({
          tutorialId: tid,
          field: 'demoIds',
          message: `Demo ID "${demoId}" does not exist in DEMO_PROJECTS.`,
        });
      }
      if (seenDemoRefs.has(demoId)) {
        issues.push({
          tutorialId: tid,
          field: 'demoIds',
          message: `Duplicate demo reference "${demoId}" in tutorial.`,
        });
      }
      seenDemoRefs.add(demoId);
    }

    const expectedGuard = tutorial.demoIds.length > 0;
    if (tutorial.requiresUnsavedGuard !== expectedGuard) {
      issues.push({
        tutorialId: tid,
        field: 'requiresUnsavedGuard',
        message: `Expected requiresUnsavedGuard=${String(expectedGuard)} when demoIds.length=${tutorial.demoIds.length}.`,
      });
    }

    checkBilingualText(tid, 'title', tutorial.title, issues);
    checkBilingualList(tid, 'objectives', tutorial.objectives, issues);
    checkBilingualList(tid, 'mathPrerequisites', tutorial.mathPrerequisites, issues);
    checkBilingualList(tid, 'toolPrerequisites', tutorial.toolPrerequisites, issues);
    checkBilingualList(tid, 'constructionSteps', tutorial.constructionSteps, issues);
    checkBilingualList(tid, 'explorationTasks', tutorial.explorationTasks, issues);
    checkBilingualList(tid, 'expectedMathResults', tutorial.expectedMathResults, issues);
    checkBilingualList(tid, 'expectedObservations', tutorial.expectedObservations, issues);
    checkBilingualList(tid, 'challengeQuestions', tutorial.challengeQuestions, issues);
    checkBilingualList(tid, 'knownLimitations', tutorial.knownLimitations, issues);
    checkBilingualText(tid, 'dataPreservationNote', tutorial.dataPreservationNote, issues);
  }

  return {
    ok: issues.length === 0,
    tutorialCount: tutorials.length,
    issues,
  };
}

export interface BilingualText {
  th: string;
  en: string;
}

export interface LearningTutorialMeta {
  id: string;
  sectionId: string;
  title: BilingualText;
  level: 'beginner' | 'intermediate' | 'advanced';
  demoIds: string[];
  objectives: BilingualText[];
  mathPrerequisites: BilingualText[];
  toolPrerequisites: BilingualText[];
  constructionSteps: BilingualText[];
  explorationTasks: BilingualText[];
  expectedMathResults: BilingualText[];
  expectedObservations: BilingualText[];
  challengeQuestions: BilingualText[];
  knownLimitations: BilingualText[];
  dataPreservationNote: BilingualText;
  requiresUnsavedGuard: boolean;
}

export interface TutorialValidationIssue {
  tutorialId: string;
  field: string;
  message: string;
}

export interface TutorialValidationReport {
  ok: boolean;
  tutorialCount: number;
  issues: TutorialValidationIssue[];
}

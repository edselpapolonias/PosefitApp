import catalog from './formIssueCatalog.json';

export const TRACKING_ACCURACY_NOTE = 'Camera tracking interrupted some attempts. Those attempts are included in the recorded accuracy.';
export const REP_ACCURACY_NOTE = 'Accuracy is the share of evaluated attempts that counted. Uncounted attempts can lower accuracy even when you reach your rep goal.';

const key = (value) => String(value || '').trim().toLowerCase().replace(/[.!]+$/, '');

const opposingCues = {
  squat: {
    ids: ['squat:insufficient-depth', 'squat:excessive-depth'],
    label: 'Inconsistent squat depth',
    cue: 'Lower to the same bottom position on each rep. Use the demonstration to choose where to reverse direction.',
  },
  plank: {
    ids: ['plank:hips-low', 'plank:hips-high'],
    label: 'Hips varied during the hold',
    cue: 'Keep your shoulders, hips, and ankles in one line throughout the hold.',
  },
  lunge: {
    ids: ['lunge:insufficient-depth', 'lunge:excessive-depth'],
    label: 'Inconsistent lunge depth',
    cue: 'Use the demonstration to find a steady bottom position and return to that same depth on each lunge.',
  },
};

function findIssueDefinition(definitions, issue, type) {
  return definitions.find((item) => item.issueId === issue.issueId
    || [item.label, ...item.aliases].some((alias) => key(alias) === key(type)));
}

export function isRetiredFormIssue(exerciseId, issue) {
  return exerciseId === 'squat' && (
    issue?.issueId === 'squat:uneven-legs'
    || key(issue?.type) === 'uneven leg movement'
    || key(issue?.label) === 'uneven leg movement'
  );
}

export function formIssueCoaching(exerciseId, issue) {
  const definition = findIssueDefinition(catalog[exerciseId] || [], issue, issue.label || issue.type);
  return {
    canonicalId: definition?.issueId,
    cameraSetup: definition?.feedbackCategory === 'camera-setup',
    cue: definition?.coachingCue || definition?.advice || (typeof issue.advice === 'string' ? issue.advice.trim() : ''),
  };
}

export function groupOpposingCoaching(exerciseId, issues) {
  const group = opposingCues[exerciseId];
  if (!group) return issues;
  const observations = issues.filter(({ canonicalId }) => group.ids.includes(canonicalId));
  if (!group.ids.every((id) => observations.some(({ canonicalId }) => canonicalId === id))) return issues;

  return issues.flatMap((issue) => {
    if (issue === observations[0]) return [{ ...group, observations }];
    return observations.includes(issue) ? [] : [issue];
  });
}

export function hasTrackingInterruptions(session) {
  const exerciseId = typeof session.exercise === 'string' ? session.exercise : session.exercise?.id;
  const issues = Array.isArray(session.formIssues) ? session.formIssues : [];
  const attempts = Array.isArray(session.analysis?.badReps) ? session.analysis.badReps : [];
  return issues.some((issue) => issue && formIssueCoaching(exerciseId, issue).cameraSetup)
    || attempts.some((attempt) => Array.isArray(attempt?.reasons) && attempt.reasons.some(
      (type) => formIssueCoaching(exerciseId, { type }).cameraSetup,
    ));
}

// Normalize recorded attempt/episode counts, never individual camera frames.
export function normalizeFormIssues(raw = [], exercise = '') {
  const exerciseId = ({ pushup: 'push-up', legraise: 'leg-raise' })[exercise] || exercise;
  const definitions = catalog[exerciseId] || [];
  const entries = Array.isArray(raw) ? raw : Object.entries(raw || {}).map(([type, count]) => ({ type, count }));
  const grouped = new Map();
  entries.forEach((entry) => {
    const type = String(entry?.type || entry?.label || '').trim();
    const count = Math.floor(Number(entry?.count));
    if (!type || !Number.isFinite(count) || count <= 0 || isRetiredFormIssue(exerciseId, entry)) return;
    const definition = findIssueDefinition(definitions, entry, type);
    const issueId = definition?.issueId || `${exerciseId}:recorded:${key(type)}`;
    const previous = grouped.get(issueId);
    grouped.set(issueId, {
      issueId, exercise: exerciseId,
      type: definition?.label || type,
      label: definition?.label || type,
      advice: definition?.advice || 'Follow the exercise guidance and complete the movement with control.',
      count: (previous?.count || 0) + count,
    });
  });
  return [...grouped.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/**
 * UI visibility for modules outside the current RMEIMS Version 1 scope.
 *
 * Version 1 records the *results* of processes run outside the system (the
 * research hearing, in-house review scoring, evaluator invitations), so the
 * screens for running those processes are hidden rather than deleted. Their
 * API routes, tables and data stay intact; flip a flag to `true` to bring the
 * screens back.
 */
export const FEATURES = {
  /** Review panels, panel membership, rubric score sheets, mentor-reviewers. */
  evaluatorScoring: false,
  /** Direct/team messaging: chat page, floating bubble, topbar inbox. */
  chat: false,
  /** Baseline/target indicator readings on Outcomes. Milestones stay. */
  outcomeIndicators: false,
  /** Compliance section: Outcomes, Ethics protocol tracking, Budget. */
  compliance: false,
  /** Ethics protocol tracking (shown inside Compliance when compliance:true). */
  ethics: false,
  /** Budget allocation and expenditure claims (shown inside Compliance when compliance:true). */
  budget: false,
};

export default FEATURES;

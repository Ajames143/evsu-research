/**
 * What to tell the researcher for each field the submit check (server
 * checkSubmissionReadiness) reports missing. Shared by the submission form, the
 * edit page and the record page, so they all word a gap the same way.
 */
export const MISSING_LABELS = {
  profile: 'Complete your researcher profile (name and department).',
  quarter: 'Select the cycle year and quarter.',
  author: 'Add at least a lead author.',
  title: 'Enter a research title.',
  documents: 'Attach the required file for this submission type.',
  presenter_name: 'Enter the presenter\'s name.',
  presenter_campus: 'Select the presenter\'s campus.',
  presenter_college: 'Enter the presenter\'s college.',
  endorsement: 'Attach the endorsement PDF from the college dean / external campus director.',
  study_dates: 'Enter the start and completion dates of the study.',
  study_status: 'Answer whether the study is on-going and whether it is published.',
  presenter_details: 'Complete the DOST Survey answers for Presenter #1 (qualification, specialization, age, sex, time spent and source of funding).',
  type_of_research: 'Select the type of research.',
  socioeconomic_objective: 'Select the socioeconomic objective your paper contributed to.',
  urdea_agenda: 'Select the URDEA agenda your paper belongs to.',
  cluster: 'Select the cluster your paper belongs to.',
};

/** The sentence for one missing field; an unknown key is shown as it is. */
export const missingFieldLabel = field => MISSING_LABELS[field] || field;

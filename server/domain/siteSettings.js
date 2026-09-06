/**
 * Public-facing keys of system_settings the Site Settings admin screen may
 * edit. The rest of the table (maintenance_mode, email_notifications, etc.)
 * stays internal — never exposed by this route.
 */
const ALLOWED_KEYS = [
  'form_instructions_proposal',
  'form_instructions_complete_paper',
];

// Instruction lists are capped to keep the submission form's sidebar readable.
const MAX_ITEMS = 20;

module.exports = { ALLOWED_KEYS, MAX_ITEMS };

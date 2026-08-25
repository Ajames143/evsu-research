const fs = require('fs');
const p = 'middleware/fileAccess.js';
let s = fs.readFileSync(p, 'utf8');

s = s.replace(
  "const db   = require('../config/db');",
  `const fileAccessRepository = require('../repositories/fileAccessRepository');
const proposalRepository   = require('../repositories/proposalRepository');
const chatRepository       = require('../repositories/chatRepository');`
);

s = s.replace(
  `  const [[doc]] = await db.query(
    \`SELECT pd.proposal_id, rp.instructor_id
       FROM proposal_documents pd
       JOIN research_proposals rp ON rp.id = pd.proposal_id
      WHERE pd.file_path = ?\`,
    [storedPath]
  );`,
  `  const doc = await fileAccessRepository.findProposalDocumentOwner(storedPath);`
);

s = s.replace(
  `  const [authored] = await db.query(
    'SELECT id FROM submission_authors WHERE proposal_id = ? AND instructor_id = ? LIMIT 1',
    [doc.proposal_id, user.instructor_id]
  );
  return authored.length > 0;`,
  `  const authored = await proposalRepository.findAuthorship(doc.proposal_id, user.instructor_id);
  return !!authored;`
);

s = s.replace(
  `  const [[row]] = await db.query(
    \`SELECT m.conversation_id
       FROM message_attachments ma
       JOIN messages m ON m.id = ma.message_id
      WHERE ma.file_path = ?\`,
    [storedPath]
  );
  if (!row) return false;

  const [part] = await db.query(
    'SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1',
    [row.conversation_id, user.id]
  );
  return part.length > 0;`,
  `  const row = await fileAccessRepository.findAttachmentConversation(storedPath);
  if (!row) return false;

  const participation = await chatRepository.findParticipation(row.conversation_id, user.id);
  return !!participation;`
);

s = s.replace(
  `  const [[row]] = await db.query(
    'SELECT status FROM policies WHERE file_path = ? AND deleted_at IS NULL',
    [storedPath]
  );`,
  `  const row = await fileAccessRepository.findPolicyStatus(storedPath);`
);

s = s.replace(
  `  const [[row]] = await db.query(
    \`SELECT d.instructor_id
       FROM presentation_documents pd
       JOIN dissemination_records d ON d.id = pd.record_id
      WHERE pd.file_path = ? AND d.deleted_at IS NULL\`,
    [storedPath]
  );`,
  `  const row = await fileAccessRepository.findPresentationDocumentOwner(storedPath);`
);

s = s.replace(
  `  const [rows] = await db.query('SELECT user_id FROM faculty WHERE photo = ? LIMIT 1', [storedFilename]);
  return rows.length > 0;`,
  `  const row = await fileAccessRepository.findPhotoOwner(storedFilename);
  return !!row;`
);

fs.writeFileSync(p, s);
console.log('done');

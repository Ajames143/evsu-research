-- ============================================================
-- Migration 053: Seed editable form instructions into system_settings
-- Two keys hold the numbered instruction list for each submission form.
-- The value is a JSON array of plain-text strings (each item = one <li>).
-- HTML links are intentionally kept out of the DB value; the client renders
-- them as plain text so the admin never has to write raw HTML.
-- ============================================================

INSERT IGNORE INTO system_settings (setting_key, setting_value, description) VALUES
  (
    'form_instructions_proposal',
    '["Prepare the R&D Research Proposal in MS Word Format. You may access the R&D Proposal Form, Endorsement Form and R&D Proposal Evaluation Form (for your guidance on how proposals are evaluated) here: https://drive.google.com/drive/folders/1LJHVdfWWC-Yd7ZlHD2xS8OXE-y0_wybf?usp=drive_link","Rename the files using this format: Surname_College_FirstFourWordsoftheTitle, and Surname_College_FirstFourWordsoftheTitle_Endorse.","Upload the proposal here on or before August 21, 2026 at 11:59 PM. Late submissions will not be accepted.","Make sure that the entries are correct because you will not be able to edit them after clicking \\"submit.\\"","If you have more than one proposal to submit, please submit another response to this Google Form for each proposal. One proposal per submission only.","Please be assured that we have received your proposal once Google Form sends your email with a copy of your response. If you have not received it, please repeat the submission.","Please note that the proposals submitted will be screened for completeness, duplicity, and quality.","If you encounter problems in your submission, please contact Prof. Bernard Niño Q. Membrebe, MDM, Director, Research Office at bernardnino.membrebe@evsu.edu.ph or the ORD Staff at ord.staff@evsu.edu.ph."]',
    'Numbered instruction items shown on the EVSU R&D Proposal Submission form (JSON array of strings)'
  ),
  (
    'form_instructions_complete_paper',
    '["Submit ongoing (with sufficient data), completed, and published researches in PDF format.","In-House Review Evaluation Forms for Best Paper Awards (for your guidance on how papers are evaluated, please note that published articles will not be part of the said award): https://docs.google.com/document/d/1JcAF-4kwgOJKbAvBhQ1QnBh3iMhtFS3A/edit?usp=drive_link","Rename the files using this format: Surname_College_FirstFourWordsoftheTitle","Upload the paper here on or before August 21, 2026, at 11:59 PM. Late submissions will not be accepted.","Make sure that the entries are correct because you will not be able to edit them after clicking \\"submit.\\"","If you have more than one paper to submit, please submit another response to this Google Form for each proposal. One proposal per submission only.","Please be assured that we have received your submission once Google Form sends your email with a copy of your response. If you have not received it, please repeat the submission.","Please note that the paper submitted will be screened for completeness and quality.","If you encounter problems in your submission, please contact Prof. Bernard Niño Q. Membrebe, MDM, Director, Research Office at bernardnino.membrebe@evsu.edu.ph or the ORD Staff at ord.staff@evsu.edu.ph."]',
    'Numbered instruction items shown on the EVSU In-House Review Submission form (JSON array of strings)'
  );

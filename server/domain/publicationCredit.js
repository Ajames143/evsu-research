/** The aliases p (publication) and f (faculty) are shared by the credit queries. */
const CREDITED_PUBLICATION = `(p.instructor_id = f.id OR EXISTS (
  SELECT 1 FROM publication_co_authors pca
   WHERE pca.publication_id = p.id AND pca.faculty_id = f.id
))`;

module.exports = { CREDITED_PUBLICATION };

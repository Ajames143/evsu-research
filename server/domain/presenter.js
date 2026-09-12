/**
 * Matching a presenter to the faculty record that describes them.
 *
 * The submission form used to ask for Campus of Presenter and College of
 * Presenter as free choices, so the same person could be filed under two
 * campuses across two submissions. These helpers let the roster answer both
 * questions from the presenter's own profile instead.
 *
 * Pure functions — no database, no request — so the matching rules can be
 * read and tested on their own.
 */

/**
 * A name as an order-independent key: the presenter roster stores
 * "Surname, Given" while the profile holds given and family names in their own
 * columns, so the two are compared as a sorted set of words.
 */
function nameKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
}

/** True when both strings name the same person, whichever way round. */
function sameName(a, b) {
  const left = nameKey(a);
  return Boolean(left) && left === nameKey(b);
}

/** A faculty row's full name, middle name included when there is one. */
function fullName(faculty) {
  return [faculty.first_name, faculty.middle_name, faculty.last_name].filter(Boolean).join(' ');
}

/**
 * The comparable core of an academic unit's name.
 *
 * A profile's college and the schools list describe the same units in
 * different words — "College of Arts and Sciences" against "School of Arts &
 * Science" — so the leading "College of" / "School of" is dropped, "&" is
 * read as "and", and a trailing plural is trimmed off each word.
 */
function unitKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/^\s*(college|school|institute)\s+of\s+/, '')
    .split(/\s+/)
    .filter(Boolean)
    .map(word => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word))
    .join(' ');
}

/**
 * The school list's spelling of a profile's college, or null when the two
 * cannot be matched.
 *
 * Only an exact match on the unit's core counts: "College of Engineering"
 * resolves to "School of Engineering", but "College of Industrial Technology"
 * does NOT resolve to "School of Technology" — they are different units, and
 * guessing here would file a paper under the wrong school. A null answer
 * leaves the picker empty for the author to choose, which is the honest
 * outcome.
 */
function resolveSchoolName(college, schoolNames) {
  const key = unitKey(college);
  if (!key) return null;
  return schoolNames.find(name => unitKey(name) === key) || null;
}

/**
 * Campus and college for one presenter, read from the faculty roster.
 *
 * Returns nulls when the roster holds nobody by that name — an external
 * presenter, or a spelling the match cannot bridge — so the form asks rather
 * than inventing an affiliation.
 */
function presenterProfile(name, directory, schoolNames) {
  const person = directory.find(faculty => sameName(name, fullName(faculty)));
  if (!person) return { faculty_id: null, campus: null, college: null };
  return {
    faculty_id: person.id,
    campus: person.campus || null,
    college: resolveSchoolName(person.college, schoolNames),
  };
}

module.exports = { nameKey, sameName, fullName, unitKey, resolveSchoolName, presenterProfile };

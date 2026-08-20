/**
 * CommonJS stand-in for `uuid` under Jest.
 *
 * uuid v14 ships ESM only, and this project's Jest setup does not transform
 * node_modules — so requiring any route that reaches middleware/upload.js
 * (proposals, chat, settings) failed to even load. Only v4 is used in the
 * codebase; the value just has to be unique per call.
 */
let counter = 0;
const v4 = () => `test-uuid-${++counter}-${Date.now().toString(36)}`;

module.exports = { v4, default: { v4 } };

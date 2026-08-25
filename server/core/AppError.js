/**
 * Typed application errors.
 *
 * Handlers throw these instead of writing a status + body inline, which keeps
 * HTTP concerns out of the service layer: a service says "this proposal does
 * not exist", and the error handler decides that means 404.
 *
 * `expose` marks an error as *operational* — a message written for the caller,
 * safe to return verbatim. Unexpected errors (a driver failure, a bug) stay
 * unexposed and are masked in production, exactly as before.
 */
class AppError extends Error {
  constructor(message, status = 500, { details = null, expose = status < 500 } = {}) {
    super(message);
    this.name    = this.constructor.name;
    this.status  = status;
    this.details = details;
    this.expose  = expose;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

class BadRequestError   extends AppError { constructor(m = 'Bad request.',  d) { super(m, 400, { details: d }); } }
class UnauthorizedError extends AppError { constructor(m = 'Unauthorized.', d) { super(m, 401, { details: d }); } }
class ForbiddenError    extends AppError { constructor(m = 'Forbidden.',    d) { super(m, 403, { details: d }); } }
class NotFoundError     extends AppError { constructor(m = 'Not found.',    d) { super(m, 404, { details: d }); } }
class ConflictError     extends AppError { constructor(m = 'Conflict.',     d) { super(m, 409, { details: d }); } }

module.exports = {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
};

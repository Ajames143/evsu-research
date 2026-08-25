const { validationResult } = require('express-validator');
const { BadRequestError } = require('../core/AppError');

/**
 * Turns express-validator's findings into a rejected request.
 *
 * Surfaces the first failure, which is what every route that used its own copy
 * of this did. Placed after the validation chain and before the controller.
 */
const validateBody = (req, _res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return next(new BadRequestError(errors.array()[0].msg));
  next();
};

module.exports = { validateBody };

const { validationResult } = require('express-validator');

/**
 * Runs after express-validator chains; returns 400 with clear error
 * messages if any validation failed. Prevents bad/malicious input
 * from reaching controllers or the database.
 */
function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Data yang dikirim tidak valid.',
      details: errors.array().map((e) => ({ field: e.path, message: e.msg }))
    });
  }
  next();
}

module.exports = { handleValidationErrors };

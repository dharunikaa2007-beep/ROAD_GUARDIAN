// utils/asyncHandler.js
// Wraps an async route handler so a rejected promise (e.g. an awaited
// DB call that throws) is passed to Express's error handler instead
// of crashing the process or hanging the request.
function asyncHandler(fn) {
  return function (req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;

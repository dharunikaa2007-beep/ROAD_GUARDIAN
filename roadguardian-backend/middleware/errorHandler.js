// middleware/errorHandler.js
// Last middleware in the chain. Converts thrown/rejected errors into
// safe JSON responses — real error detail goes to the server log,
// never to the client, so we don't leak SQL text, file paths or
// stack traces into a JSON response.

function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Not found.' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error('[error]', err);

  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: `Image too large. Max ${process.env.MAX_UPLOAD_MB || 5}MB.` });
  }
  if (err && err.message && err.message.startsWith('Only JPEG')) {
    return res.status(400).json({ error: err.message });
  }
  // MySQL duplicate-entry (e.g. email already registered)
  if (err && err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'That record already exists.' });
  }

  const status = err.status || 500;
  const message = status === 500 ? 'Something went wrong on our end.' : err.message;
  res.status(status).json({ error: message });
}

module.exports = { notFoundHandler, errorHandler };

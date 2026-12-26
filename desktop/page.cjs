const { fileURLToPath } = require('node:url');

/**
 * Is this URL our own page? Compares paths, not URL text: Node writes "~" as %7E and Chromium does not,
 * and the portable .exe unpacks under short names such as C:\Users\STEPHE~1.
 */
exports.samePage = (url, page) => {
  if (!url.startsWith('file:')) return false;
  try { return fileURLToPath(url.split(/[?#]/)[0]).toLowerCase() === page.toLowerCase(); } catch { return false; }
};

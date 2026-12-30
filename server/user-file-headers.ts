/**
 * Uploaded files are served from the same origin as the app.
 * These headers prevent that scripts inside of an uploaded file (e.g. svg or html) are executed.
 */
export const userFileHeaders = {
  "Content-Security-Policy": "sandbox; script-src 'none'",
  "X-Content-Type-Options": "nosniff",
};

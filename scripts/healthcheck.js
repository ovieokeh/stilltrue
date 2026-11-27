// Container health check: exits 0 when the server answers on its port, 1 otherwise.
// Used by Coolify ("node healthcheck.js"). The slim Node image has no curl or wget.
const port = process.env.PORT || 3000;

fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) })
  .then((response) => process.exit(response.ok ? 0 : 1))
  .catch(() => process.exit(1));

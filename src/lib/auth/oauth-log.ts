/**
 * Temporary diagnostics for assistant sign-in: one log line per token request, with why it failed.
 * Logs only what identifies the request's shape. Never codes, verifiers, secrets or whole assertions.
 * Remove once assistant connections are confirmed working again.
 */

const TOKEN = /\/oauth2\/token$/;

/** The non-secret parts of a client assertion (a signed JWT): who signed it, for whom, with which key. */
function describeAssertion(assertion: string | null) {
  if (!assertion) return null;
  const decode = (part: string | undefined) => {
    try {
      return JSON.parse(Buffer.from(part ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;
    } catch {
      return {};
    }
  };
  const [head, body] = assertion.split('.');
  const header = decode(head);
  const claims = decode(body);
  const now = Math.floor(Date.now() / 1000);
  return {
    alg: header.alg,
    kid: header.kid,
    typ: header.typ,
    iss: claims.iss,
    sub: claims.sub,
    aud: claims.aud,
    expiresIn: typeof claims.exp === 'number' ? claims.exp - now : undefined,
    issuedAgo: typeof claims.iat === 'number' ? now - claims.iat : undefined,
    hasJti: typeof claims.jti === 'string',
  };
}

/** Reads the shape of a token request without consuming the original body. */
export async function describeTokenRequest(request: Request) {
  if (request.method !== 'POST' || !TOKEN.test(new URL(request.url).pathname)) return null;
  const type = request.headers.get('content-type') ?? '';
  let fields: Record<string, string> = {};
  try {
    const text = await request.clone().text();
    fields = type.includes('json') ? (JSON.parse(text) as Record<string, string>) : Object.fromEntries(new URLSearchParams(text));
  } catch {
    // Unreadable body: log what we can.
  }
  const authorization = request.headers.get('authorization');
  return {
    contentType: type,
    grant: fields.grant_type,
    client: fields.client_id,
    resource: fields.resource,
    scope: fields.scope,
    hasCode: !!fields.code,
    hasVerifier: !!fields.code_verifier,
    hasRefreshToken: !!fields.refresh_token,
    redirectUri: fields.redirect_uri,
    assertionType: fields.client_assertion_type,
    assertion: describeAssertion(fields.client_assertion ?? null),
    authHeader: authorization ? authorization.split(' ')[0] : null,
    dpop: request.headers.has('dpop'),
    userAgent: request.headers.get('user-agent'),
  };
}

/** Logs a token request's result: a short line when it worked, the details and error when it didn't. */
export async function logTokenResult(shape: Awaited<ReturnType<typeof describeTokenRequest>>, response: Response) {
  if (!shape) return;
  if (response.ok) {
    console.log(`[oauth] token ${response.status} grant=${shape.grant} client=${shape.client ?? shape.assertion?.iss ?? '?'}`);
    return;
  }
  const error = await response
    .clone()
    .text()
    .then((text) => text.slice(0, 400))
    .catch(() => '');
  console.warn(`[oauth] token ${response.status} ${error} ${JSON.stringify(shape)}`);
}

import { isPlatformOwner } from './platform-owner.js';
import { sessionStorageId } from './session-token.js';
import { normalizeEmail, parseCookies, randomToken, sessionCookie } from './util.js';

const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

function decode(segment) {
  return Uint8Array.from(atob(segment.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}

function claims(segment) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decode(segment)));
}

function denied(stage, reason) {
  console.warn('owner_preview_access', stage, reason);
  return null;
}

async function verifyOwnerAccess(request, env, step) {
  const issuer = env.V2_ACCESS_TEAM_DOMAIN;
  const audience = env.V2_ACCESS_AUD;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return denied('missing_jwt_header',
    parseCookies(request).CF_Authorization ? 'access_cookie_present' : 'access_cookie_absent');
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer ?? '') ||
      !/^[a-f0-9]{64}$/.test(audience ?? '')) return denied('jwt_validation', 'configuration');
  if (token.length > 8192 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) {
    return denied('jwt_validation', 'format');
  }

  const [header, payload, signature] = token.split('.');
  step('header_decode');
  const { alg, kid, crit } = claims(header);
  if (crit !== undefined || alg !== 'RS256' || typeof kid !== 'string' || !kid) return denied('jwt_validation', 'header');

  step('key_fetch');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  let keys;
  try {
    const response = await fetch(issuer + '/cdn-cgi/access/certs', {
      redirect: 'manual', signal: controller.signal,
    });
    if (!response.ok) return denied('jwt_validation', 'key_endpoint');
    step('key_decode');
    ({ keys } = await response.json());
  } finally {
    clearTimeout(timeout);
  }
  const jwk = keys.find(key => key.kid === kid && key.kty === 'RSA' &&
    key.alg === 'RS256' && key.use === 'sig');
  if (!jwk) return denied('jwt_validation', 'key_selection');
  step('key_import');
  const key = await crypto.subtle.importKey('jwk', jwk, rsa, false, ['verify']);
  step('signature_verify');
  if (!await crypto.subtle.verify(rsa, key, decode(signature),
    new TextEncoder().encode(header + '.' + payload))) return denied('jwt_validation', 'signature');

  step('claims_decode');
  const identity = claims(payload);
  const now = Math.floor(Date.now() / 1000);
  if (identity.iss !== issuer) return denied('jwt_validation', 'issuer');
  if (!Array.isArray(identity.aud) || !identity.aud.includes(audience)) return denied('jwt_validation', 'audience');
  if (!Number.isSafeInteger(identity.exp) || identity.exp <= now ||
      (identity.nbf !== undefined && (!Number.isSafeInteger(identity.nbf) || identity.nbf > now))) {
    return denied('jwt_validation', 'lifetime');
  }
  if (typeof identity.email !== 'string' || !isPlatformOwner(env, identity)) return denied('owner_matching', 'denied');
  return { email: normalizeEmail(identity.email), exp: identity.exp };
}

export async function establishOwnerPreviewSession(request, env) {
  let identity;
  let stage = 'input';
  try {
    identity = await verifyOwnerAccess(request, env, value => { stage = value; });
  } catch {
    return denied('jwt_validation', stage + '_exception');
  }
  if (!identity) return null;

  const token = randomToken(32);
  const id = await sessionStorageId(token);
  const expiresAt = identity.exp * 1000;
  const now = Date.now();
  if (!Number.isSafeInteger(expiresAt) || expiresAt - now < 1000) return null;

  // The owner can sign in on a fresh preview database. Existing users and
  // workspace data are preserved, and this flow never runs email hooks.
  try {
    await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO users (email, created_at, trial_ends_at, status) VALUES (?, ?, ?, 'active')")
      .bind(identity.email, now, now),
    env.DB.prepare('INSERT INTO sessions (id, email, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .bind(id, identity.email, now, expiresAt),
    ]);
  } catch {
    return denied('d1_session_creation', 'batch_failed');
  }
  const remaining = Math.floor((expiresAt - Date.now()) / 1000);
  return remaining > 0 ? sessionCookie(token, remaining) : null;
}

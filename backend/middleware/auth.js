import crypto from 'node:crypto';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export const ROLE_PERMISSIONS = {
  admin: [
    'dashboard:read',
    'inventory:read',
    'inventory:write',
    'inventory:delete',
    'prescriptions:read',
    'prescriptions:write',
    'pos:write',
    'patients:read',
    'patients:write',
    'reminders:write',
    'claims:read',
    'claims:write',
    'reorders:write',
    'branches:write',
    'staff:write',
    'invoices:read',
    'invoices:pay',
  ],
  pharmacist: [
    'dashboard:read',
    'inventory:read',
    'inventory:write',
    'prescriptions:read',
    'prescriptions:write',
    'pos:write',
    'patients:read',
    'patients:write',
    'reminders:write',
    'claims:read',
    'claims:write',
    'reorders:write',
    'branches:read',
    'invoices:read',
  ],
  cashier: [
    'dashboard:read',
    'inventory:read',
    'pos:write',
    'patients:read',
    'claims:read',
    'invoices:read',
    'invoices:pay',
  ],
  patient: ['prescriptions:read', 'invoices:read', 'invoices:pay'],
};

function base64UrlEncode(input) {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signSegment(payloadB64) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
}

export function issueSessionToken(user) {
  const payload = {
    staffId: user.staffId,
    name: user.name,
    email: user.email,
    role: user.role,
    branchId: user.branchId,
    linkedPatientId: user.linkedPatientId || null,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = signSegment(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = signSegment(encoded);

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.staffId || !parsed.role || !ROLE_PERMISSIONS[parsed.role]) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derivedBuf.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, keyBuf);
}

export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please establish a session.' });
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
  req.user = session;
  return next();
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Role "${req.user.role}" does not have permission for this action.`,
      });
    }
    return next();
  };
}

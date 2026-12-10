import { randomUUID } from 'node:crypto';

export function requestSecurity(production) {
  return (req, res, next) => {
    req.id = randomUUID();
    res.set({
      'X-Request-Id': req.id,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'Cache-Control': 'no-store'
    });
    if (production) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  };
}

export function restrictOrigins(configured, production) {
  const allowed = new Set((configured || '').split(',').map(origin => origin.trim()).filter(Boolean));
  return (req, res, next) => {
    const origin = req.get('Origin');
    const isLocal = !production && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin || '');
    if (origin && !allowed.has(origin) && !isLocal) {
      return res.status(403).json({ success: false, message: 'This frontend origin is not allowed.' });
    }
    next();
  };
}

export function validateRequestKeys(req, res, next) {
  if (Object.values(req.query).some(Array.isArray)) {
    return res.status(400).json({ success: false, message: 'Provide each query parameter once.' });
  }
  const pending = [req.body, req.query];
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== 'object') continue;
    for (const [key, child] of Object.entries(value)) {
      if (key.startsWith('$') || /[.\[\]]/.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key)) {
        return res.status(400).json({ success: false, message: 'Invalid request field.' });
      }
      if (child && typeof child === 'object') pending.push(child);
    }
  }
  next();
}

export function limitRequests({ max, windowMs, now = Date.now }) {
  const clients = new Map();
  let expiresAt = now() + windowMs;
  return (req, res, next) => {
    const time = now();
    if (time >= expiresAt) {
      clients.clear();
      expiresAt = time + windowMs;
    }
    const key = req.ip;
    const hits = clients.get(key) ?? 0;
    if (hits >= max || (!hits && clients.size >= 10000)) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((expiresAt - time) / 1000))));
      return res.status(429).json({ success: false, message: 'Too many requests. Try again shortly.' });
    }
    clients.set(key, hits + 1);
    next();
  };
}

/**
 * services/inviteService.js  (Week 3)
 * Invitation tokens: 24 random bytes (48 hex chars), valid for 7 days.
 * Only the SHA-256 hash is stored, so a database leak does not leak working
 * invitation links. No email is sent: the admin copies the link and shares it.
 */
const crypto = require('crypto');

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function createInviteToken() {
  const token = crypto.randomBytes(24).toString('hex');
  return { token, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) };
}

module.exports = { createInviteToken, hashToken, INVITE_TTL_MS };

const express = require('express');
const jwt = require('jsonwebtoken');
const {
  createUser,
  getUserByEmailOrUsername,
  getUserById,
  comparePassword,
} = require('../db');
const { sendWelcomeEmail, sendLoginNotificationEmail } = require('../lib/email');


const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ error: 'Missing authorization token' });
  }

  const token = header.replace('Bearer ', '');
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid authorization token' });
  }
}

router.post('/register', async (req, res) => {
  const { name, username, email, password, avatar = '', bio = '', interests = [] } = req.body || {};
  if (!name || !username || !email || !password) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  const existing = await getUserByEmailOrUsername(email);
  if (existing) {
    return res.status(409).json({ error: 'User already exists' });
  }

  const user = await createUser({ name, username, email, password, avatar, bio, interests });
  void sendWelcomeEmail(user.email, user.name);
  res.json({ token: signToken(user), user: sanitizeUser(user) });
});

router.post('/login', async (req, res) => {
  const { identifier, password } = req.body || {};
  if (!identifier || !password) {
    return res.status(400).json({ error: 'Identifier and password are required' });
  }

  const user = await getUserByEmailOrUsername(identifier);
  if (!user || !comparePassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const userAgent = req.headers['user-agent'] || 'Unknown Device';
  void sendLoginNotificationEmail(user.email, user.name, userAgent);

  res.json({ token: signToken(user), user: sanitizeUser(user) });
});

router.get('/me', authMiddleware, async (req, res) => {
  const user = await getUserById(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({ user: sanitizeUser(user) });
});

function sanitizeUser(user) {
  const { password_hash, ...rest } = user;
  return rest;
}

module.exports = router;
module.exports.authMiddleware = authMiddleware;

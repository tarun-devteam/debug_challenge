const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { findByUsername, findById } = require('./users');

const router = express.Router();

// POST /auth/login  { username, password }  ->  { token, user }
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).json({ error: 'username and password are required strings' });
  }

  const user = findByUsername(username);
  if (!user) {
    return res.status(401).json({ error: 'invalid credentials' });
  }

  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (!passwordOk) {
    return res.status(401).json({ error: 'invalid credentials' });
  }

  const token = jwt.sign(
    { id: user.id, username: user.username },
    process.env.JWT_SECRET || 'dev-secret',
    { expiresIn: '1h' }
  );

  res.json({ token, user: { id: user.id, username: user.username } });
});

// Middleware: requires "Authorization: Bearer <token>" and sets req.user
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'missing or malformed Authorization header' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret');
    const user = findById(payload.id);
    if (!user) {
      return res.status(401).json({ error: 'user no longer exists' });
    }
    req.user = { id: user.id, username: user.username };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'invalid token' });
  }
}

// GET /auth/me -> the logged in user
router.get('/me', requireAuth, (req, res) => {
  res.json(req.user);
});

module.exports = { router, requireAuth };

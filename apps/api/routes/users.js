const express = require('express');
const { authMiddleware } = require('./auth');
const { getUserProfile, updateUserProfile } = require('../db');

const router = express.Router();

router.get('/me', authMiddleware, async (req, res) => {
  const profile = await getUserProfile(req.user.id);
  res.json(profile);
});

router.patch('/me', authMiddleware, async (req, res) => {
  const { name, bio, avatar, interests } = req.body || {};
  const updated = await updateUserProfile(req.user.id, { name, bio, avatar, interests });
  res.json({ user: updated });
});

module.exports = router;

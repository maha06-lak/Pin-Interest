const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const { authMiddleware } = require('./auth');
const {
  listPosts,
  getPostById,
  addComment,
  toggleLike,
  toggleSave,
  createPost,
  deletePost,
  listComments,
} = require('../db');

const router = express.Router();
const uploadDir = path.join(__dirname, '..', 'uploads');
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const safe = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    cb(null, safe);
  },
});

const upload = multer({ storage });

function resolveUserId(req) {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }

  try {
    const payload = jwt.verify(header.replace('Bearer ', ''), JWT_SECRET);
    return payload.id || null;
  } catch {
    return null;
  }
}

function normalizeCategoriesInput(value) {
  if (Array.isArray(value)) {
    return value.filter(Boolean).map((item) => String(item).trim()).filter(Boolean);
  }

  if (!value) {
    return [];
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return [];
    }

    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter(Boolean).map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      // fall back to comma-separated strings
    }

    return trimmed.split(',').map((item) => item.trim()).filter(Boolean);
  }

  return [];
}

router.get('/', async (req, res) => {
  const userId = resolveUserId(req);
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const categories = normalizeCategoriesInput(req.query.categories || category);
  const limit = Number(req.query.limit || 12);
  const offset = Number(req.query.offset || 0);

  const posts = await listPosts({ userId, search, category, categories, limit, offset });
  res.json({ posts });
});

router.get('/:id', async (req, res) => {
  const userId = resolveUserId(req);
  const post = await getPostById(req.params.id, userId);
  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }

  const comments = await listComments(req.params.id);
  res.json({ post, comments });
});

router.post('/', authMiddleware, upload.single('image'), async (req, res) => {
  const { title, description, category, imageUrl } = req.body;
  const categories = normalizeCategoriesInput(req.body.categories || category);
  const primaryCategory = categories[0] || (typeof category === 'string' ? category.trim() : '');

  if (!title || !description || !primaryCategory) {
    return res.status(400).json({ error: 'Title, description, and at least one category are required' });
  }

  const resolvedImage = req.file
    ? `/uploads/${req.file.filename}`
    : imageUrl || 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=900&q=80';

  const post = await createPost({
    userId: req.user.id,
    title,
    description,
    category: primaryCategory,
    categories,
    imageUrl: resolvedImage,
    imageAlt: title,
  });

  res.status(201).json({ post });
});

router.post('/:id/comments', authMiddleware, async (req, res) => {
  const { body } = req.body || {};
  if (!body) {
    return res.status(400).json({ error: 'Comment text is required' });
  }

  const comment = await addComment({ postId: req.params.id, userId: req.user.id, body });
  res.status(201).json({ comment });
});

router.post('/:id/like', authMiddleware, async (req, res) => {
  const result = await toggleLike({ userId: req.user.id, postId: req.params.id });
  res.json(result);
});

router.post('/:id/save', authMiddleware, async (req, res) => {
  const result = await toggleSave({ userId: req.user.id, postId: req.params.id });
  res.json(result);
});
router.delete('/:id', authMiddleware, async (req, res) => {
  const result = await deletePost({ postId: req.params.id, userId: req.user.id });

  if (result.error === 'not_found') {
    return res.status(404).json({ error: 'Post not found' });
  }

  if (result.error === 'forbidden') {
    return res.status(403).json({ error: 'You can only delete your own posts' });
  }

  res.json({ deleted: true });
});

module.exports = router;

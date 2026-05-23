require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pinspire';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    username: { type: String, required: true, trim: true, unique: true },
    email: { type: String, required: true, trim: true, unique: true },
    passwordHash: { type: String, required: true },
    bio: { type: String, default: '' },
    avatar: { type: String, default: '' },
    interests: { type: [String], default: [] },
  },
  { timestamps: true },
);

const postSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    categories: { type: [String], default: [] },
    imageUrl: { type: String, required: true },
    imageAlt: { type: String, default: '' },
  },
  { timestamps: true },
);

const commentSchema = new mongoose.Schema(
  {
    postId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    body: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

const likeSchema = new mongoose.Schema(
  {
    postId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true },
);

const saveSchema = new mongoose.Schema(
  {
    postId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true },
);

likeSchema.index({ postId: 1, userId: 1 }, { unique: true });
saveSchema.index({ postId: 1, userId: 1 }, { unique: true });

const User = mongoose.models.User || mongoose.model('User', userSchema);
const Post = mongoose.models.Post || mongoose.model('Post', postSchema);
const Comment = mongoose.models.Comment || mongoose.model('Comment', commentSchema);
const Like = mongoose.models.Like || mongoose.model('Like', likeSchema);
const Save = mongoose.models.Save || mongoose.model('Save', saveSchema);

mongoose.set('strictQuery', true);

let connectPromise = null;

async function createDb() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectPromise) {
    connectPromise = mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
  }

  try {
    await connectPromise;
    return mongoose.connection;
  } catch (error) {
    connectPromise = null;
    throw error;
  }
}

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

function comparePassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

function normalizeInterests(value) {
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

function normalizeCategories(value) {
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

function toObjectId(value) {
  if (!value) {
    return null;
  }

  if (value instanceof mongoose.Types.ObjectId) {
    return value;
  }

  if (typeof value === 'string' && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }

  return null;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildUserPayload(doc, includePassword = false) {
  if (!doc) {
    return null;
  }

  const payload = {
    id: doc._id ? doc._id.toString() : doc.id,
    name: doc.name,
    username: doc.username,
    email: doc.email,
    bio: doc.bio || '',
    avatar: doc.avatar || '',
    interests: normalizeInterests(doc.interests),
    created_at: doc.createdAt ? doc.createdAt.toISOString() : doc.created_at,
  };

  if (includePassword) {
    payload.password_hash = doc.passwordHash || doc.password_hash || '';
  }

  return payload;
}

function buildAuthorPayload(doc) {
  if (!doc) {
    return {
      name: '',
      username: '',
      avatar: '',
    };
  }

  return {
    name: doc.name || '',
    username: doc.username || '',
    avatar: doc.avatar || '',
  };
}

async function getCounts(postIds) {
  if (!postIds.length) {
    return { likes: {}, comments: {} };
  }

  const [likes, comments] = await Promise.all([
    Like.aggregate([
      { $match: { postId: { $in: postIds } } },
      { $group: { _id: '$postId', count: { $sum: 1 } } },
    ]),
    Comment.aggregate([
      { $match: { postId: { $in: postIds } } },
      { $group: { _id: '$postId', count: { $sum: 1 } } },
    ]),
  ]);

  const likesMap = likes.reduce((accumulator, item) => {
    accumulator[item._id.toString()] = item.count;
    return accumulator;
  }, {});

  const commentsMap = comments.reduce((accumulator, item) => {
    accumulator[item._id.toString()] = item.count;
    return accumulator;
  }, {});

  return { likes: likesMap, comments: commentsMap };
}

async function getUserFlags(userId, postIds) {
  if (!userId || !postIds.length) {
    return { liked: new Set(), saved: new Set() };
  }

  const userObjectId = toObjectId(userId);
  const [liked, saved] = await Promise.all([
    Like.find({ userId: userObjectId, postId: { $in: postIds } }).select('postId').lean(),
    Save.find({ userId: userObjectId, postId: { $in: postIds } }).select('postId').lean(),
  ]);

  return {
    liked: new Set(liked.map((item) => item.postId.toString())),
    saved: new Set(saved.map((item) => item.postId.toString())),
  };
}

function buildPostPayload(post, counts = {}, flags = {}) {
  const author = post.userId && typeof post.userId === 'object' ? buildAuthorPayload(post.userId) : buildAuthorPayload(null);
  const categories = normalizeCategories(post.categories);
  const fallbackCategories = categories.length ? categories : normalizeCategories(post.category);
  const primaryCategory = post.category || fallbackCategories[0] || '';

  return {
    id: post._id ? post._id.toString() : post.id,
    user_id: post.userId && post.userId._id ? post.userId._id.toString() : post.userId || '',
    title: post.title,
    description: post.description,
    category: primaryCategory,
    categories: fallbackCategories,
    image_url: post.imageUrl,
    image_alt: post.imageAlt || post.title,
    created_at: post.createdAt ? post.createdAt.toISOString() : post.created_at,
    author_name: author.name,
    author_username: author.username,
    author_avatar: author.avatar,
    likes_count: counts.likes?.[post._id?.toString()] || 0,
    comments_count: counts.comments?.[post._id?.toString()] || 0,
    is_saved: flags.saved?.has(post._id?.toString()) ? 1 : 0,
    is_liked: flags.liked?.has(post._id?.toString()) ? 1 : 0,
  };
}

async function createUser({ name, username, email, password, avatar = '', bio = '', interests = [] }) {
  await createDb();

  const user = await User.create({
    name,
    username,
    email,
    passwordHash: hashPassword(password),
    avatar,
    bio,
    interests: normalizeInterests(interests),
  });

  return buildUserPayload(user.toObject(), true);
}

async function getUserByEmailOrUsername(identifier) {
  await createDb();
  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
  }).lean();

  return buildUserPayload(user, true);
}

async function getUserById(id) {
  await createDb();
  const user = await User.findById(toObjectId(id)).lean();
  return buildUserPayload(user, true);
}

async function getUserByUsername(username) {
  await createDb();
  const user = await User.findOne({ username }).lean();
  return buildUserPayload(user, true);
}

async function createPost({ userId, title, description, category, categories, imageUrl, imageAlt }) {
  await createDb();
  const normalizedCategories = normalizeCategories(categories || category);
  const primaryCategory = normalizedCategories[0] || normalizeCategories(category)[0] || '';

  if (!primaryCategory) {
    throw new Error('Category is required');
  }

  const post = await Post.create({
    userId: toObjectId(userId),
    title,
    description,
    category: primaryCategory,
    categories: normalizedCategories,
    imageUrl,
    imageAlt,
  });

  const created = await Post.findById(post._id).populate('userId', 'name username avatar').lean();
  const counts = await getCounts([created._id]);
  const flags = await getUserFlags(userId, [created._id]);
  return buildPostPayload(created, counts, flags);
}

async function getPostById(postId, userId = null) {
  await createDb();
  const post = await Post.findById(toObjectId(postId)).populate('userId', 'name username avatar').lean();

  if (!post) {
    return null;
  }

  const counts = await getCounts([post._id]);
  const flags = await getUserFlags(userId, [post._id]);

  return buildPostPayload(post, counts, flags);
}

async function listPosts({ userId = null, search = '', category = '', categories = [], limit = 12, offset = 0 }) {
  await createDb();

  const query = {};
  const conditions = [];
  const searchTerms = search
    .split(/[,\s]+/)
    .map((term) => term.trim().toLowerCase())
    .filter(Boolean);
  const normalizedCategories = normalizeCategories(categories);
  const normalizedLegacyCategory = normalizeCategories(category);
  const categoryFilters = normalizedCategories.length ? normalizedCategories : normalizedLegacyCategory;

  if (searchTerms.length) {
    conditions.push({
      $or: searchTerms.map((term) => ({
        $or: [
          { title: { $regex: escapeRegex(term), $options: 'i' } },
          { description: { $regex: escapeRegex(term), $options: 'i' } },
          { category: { $regex: escapeRegex(term), $options: 'i' } },
          { categories: { $elemMatch: { $regex: escapeRegex(term), $options: 'i' } } },
        ],
      })),
    });
  }

  if (categoryFilters.length > 0) {
    conditions.push({
      $or: [
        { category: { $in: categoryFilters } },
        { categories: { $in: categoryFilters } },
      ],
    });
  }

  if (conditions.length === 1) {
    Object.assign(query, conditions[0]);
  } else if (conditions.length > 1) {
    query.$and = conditions;
  }

  const posts = await Post.find(query)
    .sort({ createdAt: -1 })
    .skip(Math.max(0, Number(offset) || 0))
    .limit(Math.max(1, Number(limit) || 12))
    .populate('userId', 'name username avatar')
    .lean();

  if (!posts.length) {
    return [];
  }

  const postIds = posts.map((post) => post._id);
  const counts = await getCounts(postIds);
  const flags = await getUserFlags(userId, postIds);

  return posts.map((post) => buildPostPayload(post, counts, flags));
}

async function listComments(postId) {
  await createDb();
  const comments = await Comment.find({ postId: toObjectId(postId) })
    .populate('userId', 'name username avatar')
    .sort({ createdAt: 1 })
    .lean();

  return comments.map((comment) => ({
    id: comment._id.toString(),
    post_id: comment.postId.toString(),
    user_id: comment.userId._id.toString(),
    body: comment.body,
    created_at: comment.createdAt.toISOString(),
    author_name: comment.userId.name,
    author_username: comment.userId.username,
    author_avatar: comment.userId.avatar,
  }));
}

async function addComment({ postId, userId, body }) {
  await createDb();
  const comment = await Comment.create({ postId: toObjectId(postId), userId: toObjectId(userId), body });
  const created = await Comment.findById(comment._id).populate('userId', 'name username avatar').lean();

  return {
    id: created._id.toString(),
    post_id: created.postId.toString(),
    user_id: created.userId._id.toString(),
    body: created.body,
    created_at: created.createdAt.toISOString(),
    author_name: created.userId.name,
    author_username: created.userId.username,
    author_avatar: created.userId.avatar,
  };
}

async function toggleLike({ userId, postId }) {
  await createDb();
  const existing = await Like.findOne({ userId: toObjectId(userId), postId: toObjectId(postId) });

  if (existing) {
    await Like.deleteOne({ _id: existing._id });
    return { liked: false };
  }

  await Like.create({ userId: toObjectId(userId), postId: toObjectId(postId) });
  return { liked: true };
}

async function toggleSave({ userId, postId }) {
  await createDb();
  const existing = await Save.findOne({ userId: toObjectId(userId), postId: toObjectId(postId) });

  if (existing) {
    await Save.deleteOne({ _id: existing._id });
    return { saved: false };
  }

  await Save.create({ userId: toObjectId(userId), postId: toObjectId(postId) });
  return { saved: true };
}

async function deletePost({ postId, userId }) {
  await createDb();
  const postObjectId = toObjectId(postId);
  const post = await Post.findById(postObjectId).lean();

  if (!post) {
    return { error: 'not_found' };
  }

  if (post.userId.toString() !== userId.toString()) {
    return { error: 'forbidden' };
  }

  // Remove local uploaded image file if it exists
  if (post.imageUrl && post.imageUrl.startsWith('/uploads/')) {
    const filePath = require('path').join(__dirname, post.imageUrl);
    require('fs').unlink(filePath, () => {});
  }

  // Cascade delete all related records
  await Promise.all([
    Post.deleteOne({ _id: postObjectId }),
    Comment.deleteMany({ postId: postObjectId }),
    Like.deleteMany({ postId: postObjectId }),
    Save.deleteMany({ postId: postObjectId }),
  ]);

  return { deleted: true };
}

async function getUserProfile(userId) {
  await createDb();
  const userObjectId = toObjectId(userId);
  const user = await User.findById(userObjectId).lean();

  if (!user) {
    return { user: null, posts: [], saved: [] };
  }

  const [posts, savedRecords] = await Promise.all([
    Post.find({ userId: userObjectId }).sort({ createdAt: -1 }).populate('userId', 'name username avatar').lean(),
    Save.find({ userId: userObjectId }).sort({ createdAt: -1 }).populate({ path: 'postId', populate: { path: 'userId', select: 'name username avatar' } }).lean(),
  ]);

  const postIds = posts.map((post) => post._id);
  const savedPostIds = savedRecords.map((record) => record.postId?._id).filter(Boolean);
  const counts = await getCounts([...postIds, ...savedPostIds]);
  const flags = await getUserFlags(userId, [...postIds, ...savedPostIds]);

  const mappedPosts = posts.map((post) => buildPostPayload(post, counts, flags));
  const mappedSaved = savedRecords
    .map((record) => record.postId)
    .filter(Boolean)
    .map((post) => buildPostPayload(post, counts, flags));

  return {
    user: buildUserPayload(user),
    posts: mappedPosts,
    saved: mappedSaved,
  };
}

async function updateUserProfile(userId, { name, bio, avatar, interests }) {
  await createDb();
  const update = {};

  if (name !== undefined) update.name = name;
  if (bio !== undefined) update.bio = bio;
  if (avatar !== undefined) update.avatar = avatar;
  if (interests !== undefined) update.interests = normalizeInterests(interests);

  const user = await User.findByIdAndUpdate(
    toObjectId(userId),
    update,
    { new: true, runValidators: true },
  ).lean();

  return buildUserPayload(user);
}

async function seedIfEmpty() {
  await createDb();

  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    return;
  }

  const demoUser = await createUser({
    name: 'Maya Chen',
    username: 'mayac',
    email: 'maya@pinspire.app',
    password: 'password123',
  });

  const samplePosts = [
    {
      userId: demoUser.id,
      title: 'Sunlit Studio Corner',
      description: 'A warm and tactile visual moodboard for creative workspaces.',
      category: 'Design',
      imageUrl: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=900&q=80',
      imageAlt: 'Design inspired workspace',
    },
    {
      userId: demoUser.id,
      title: 'Golden Hour Road Trip',
      description: 'A cinematic travel story captured in one flowing shot.',
      category: 'Travel',
      imageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80',
      imageAlt: 'Road trip landscape',
    },
    {
      userId: demoUser.id,
      title: 'Weekend Table Setup',
      description: 'A playful styling idea for cozy dining and entertaining.',
      category: 'Lifestyle',
      imageUrl: 'https://images.unsplash.com/photo-1482049016688-2d3e1b311543?auto=format&fit=crop&w=900&q=80',
      imageAlt: 'Lifestyle table styling',
    },
    {
      userId: demoUser.id,
      title: 'Modern Architecture Detail',
      description: 'Clean lines and dramatic shadows in a contemporary space.',
      category: 'Architecture',
      imageUrl: 'https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=900&q=80',
      imageAlt: 'Modern architecture interior',
    },
  ];

  for (const post of samplePosts) {
    await createPost(post);
  }
}

module.exports = {
  createDb,
  createUser,
  getUserByEmailOrUsername,
  getUserById,
  getUserByUsername,
  createPost,
  getPostById,
  listPosts,
  listComments,
  addComment,
  toggleLike,
  toggleSave,
  deletePost,
  getUserProfile,
  updateUserProfile,
  seedIfEmpty,
  hashPassword,
  comparePassword,
};

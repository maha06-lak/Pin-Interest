require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { createDb, seedIfEmpty } = require('./db');
const authRoutes = require('./routes/auth');
const postRoutes = require('./routes/posts');
const userRoutes = require('./routes/users');

const app = express();
const port = process.env.PORT || 4000;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

async function bootstrap() {
  try {
    await createDb();
    await seedIfEmpty();

    app.use('/api/auth', authRoutes);
    app.use('/api/posts', postRoutes);
    app.use('/api/users', userRoutes);

    app.get('/api/health', (_req, res) => {
      res.json({ ok: true, service: 'pinspire-api' });
    });

    app.listen(port, () => {
      console.log(`Pinspire API listening on http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Failed to start Pinspire API:', error);
    process.exit(1);
  }
}

bootstrap();

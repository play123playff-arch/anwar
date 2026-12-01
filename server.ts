import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import multer from 'multer';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');

function getFirebaseProjectId(): string {
  try {
    if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8')) as { projectId?: string };
      if (cfg.projectId) return cfg.projectId;
    }
  } catch {
    // fallback to env
  }
  return process.env.FIREBASE_PROJECT_ID || '';
}

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Session HMAC key (reads env or uses secure random fallback in memory)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface AdminCredential {
  username: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

interface PublicUser {
  id: string;
  name: string;
  address: string;
  normalizedKey: string;
  photoUrl: string | null;
  totalCoins: number;
  createdAt: string;
}

interface ReadingItem {
  id: string;
  category: 'magazine' | 'stories';
  title: string;
  author: string;
  description: string;
  contentText: string;
  pdfUrl: string | null;
  pdfName: string | null;
  coverUrl: string | null;
  createdAt: string;
}

interface AchievementItem {
  id: string;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  fileName: string;
  title: string;
  caption: string;
  createdAt: string;
}

interface TaskQuestion {
  id: string;
  date: string; // YYYY-MM-DD
  slot: number; // 1..10
  question: string;
  options: [string, string, string, string];
  correctIndex: number; // 0..3
  coins: number;
  createdAt: string;
}

interface TaskAttempt {
  id: string;
  userId: string;
  questionId: string;
  date: string;
  slot: number;
  selectedIndex: number;
  isCorrect: boolean;
  coinsAwarded: number;
  createdAt: string;
}

interface StoreData {
  adminCredential: AdminCredential | null;
  users: PublicUser[];
  readings: ReadingItem[];
  achievements: AchievementItem[];
  tasks: TaskQuestion[];
  attempts: TaskAttempt[];
}

function getISTDateString(offsetDays = 0): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getLast4Dates(): { date: string; label: string; dayNum: string; dayShort: string; isToday: boolean }[] {
  const result = [];
  for (let i = 0; i < 4; i++) {
    const dateStr = getISTDateString(-i);
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    const dayShort = utcDate.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const monthShort = utcDate.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    result.push({
      date: dateStr,
      label: i === 0 ? 'Today' : `${dayShort}, ${monthShort} ${d}`,
      dayNum: String(d),
      dayShort: i === 0 ? 'Today' : dayShort,
      isToday: i === 0,
    });
  }
  return result;
}

const DEFAULT_STORE: StoreData = {
  adminCredential: null,
  users: [],
  readings: [],
  achievements: [],
  tasks: [],
  attempts: [],
};

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf-8');
      return structuredClone(DEFAULT_STORE);
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      adminCredential: parsed.adminCredential ?? null,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      readings: Array.isArray(parsed.readings) ? parsed.readings : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

let store: StoreData = loadStore();
let writeChain: Promise<void> = Promise.resolve();

function persistStore(): Promise<void> {
  const snapshot = JSON.stringify(store, null, 2);
  writeChain = writeChain.then(async () => {
    const tmpPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
    await fs.promises.writeFile(tmpPath, snapshot, 'utf-8');
    await fs.promises.rename(tmpPath, STORE_PATH);
  });
  return writeChain;
}

// SSE connected clients
const sseClients = new Set<Response>();

function broadcastEvent(event: string, payload: Record<string, unknown> = {}) {
  const data = JSON.stringify({ event, ...payload, ts: Date.now() });
  for (const res of sseClients) {
    try {
      res.write(`event: ${event}\ndata: ${data}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Password hashing & token signing
function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function safeCompareStrings(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf-8');
  const bBuf = Buffer.from(b, 'utf-8');
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

interface TokenPayload {
  role: 'admin' | 'user';
  sub: string;
  exp: number;
}

function signToken(payload: Omit<TokenPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 30): string {
  const full: TokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string | undefined): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!safeCompareStrings(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return undefined;
  return auth.slice(7).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const payload = verifyToken(extractBearer(req));
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

interface AuthenticatedRequest extends Request {
  userId?: string;
}

function requireUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const payload = verifyToken(extractBearer(req));
  if (!payload || payload.role !== 'user') {
    res.status(401).json({ error: 'Please sign in with your Name and Address first.' });
    return;
  }
  const user = store.users.find((u) => u.id === payload.sub);
  if (!user) {
    res.status(401).json({ error: 'User profile not found. Please sign in again.' });
    return;
  }
  req.userId = user.id;
  next();
}

// Verify Firebase ID Tokens using Google's x509 public certs (no IAM needed)
let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedFirebaseCerts && now < cachedFirebaseCerts.expiresAt) {
    return cachedFirebaseCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedFirebaseCerts = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

async function verifyFirebaseIdToken(token: string | undefined): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
} | null> {
  if (!token) return null;
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (!payload.iat || payload.iat > nowSec + 300) return null;
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || payload.sub.length > 128) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(cert, sigBuf)) return null;

    return {
      uid: payload.sub,
      email: payload.email || '',
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

async function requireFirebaseUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  const verified = await verifyFirebaseIdToken(token);
  if (!verified || !verified.emailVerified) {
    res.status(401).json({ error: 'Verified Google Sign-In required to upload files.' });
    return;
  }
  req.userId = verified.uid;
  next();
}

// Multer setup for safe uploads
const ALLOWED_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.pdf',
  '.mp4',
  '.webm',
  '.mov',
  '.m4v',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTS.has(ext) ? ext : '';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB for video/PDF support
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const validMime =
      mime.startsWith('image/') ||
      mime.startsWith('video/') ||
      mime === 'application/pdf' ||
      mime === 'application/octet-stream';
    if (validMime && ALLOWED_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: Images, Videos (MP4/WebM/MOV), and PDFs.'));
    }
  },
});

function deleteUploadFileIfOwned(fileUrl: string | null | undefined) {
  if (!fileUrl || !fileUrl.startsWith('/uploads/')) return;
  const filename = path.basename(fileUrl);
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    fs.unlink(resolved, () => {});
  }
}

function getEnvAdminCreds(): { username: string; password: string } | null {
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  if (!password) return null;
  const username = (process.env.ADMIN_USERNAME || 'anwar').trim();
  return { username, password };
}

function buildLeaderboard(period: 'daily' | 'weekly' | 'monthly') {
  const todayStr = getISTDateString(0);
  const weekDates = new Set<string>();
  for (let i = 0; i < 7; i++) {
    weekDates.add(getISTDateString(-i));
  }
  const currentMonth = todayStr.slice(0, 7); // YYYY-MM

  const userCoinMap = new Map<string, number>();
  let totalCoinsDistributed = 0;

  for (const att of store.attempts) {
    if (att.coinsAwarded <= 0) continue;
    let matches = false;
    if (period === 'daily') {
      matches = att.date === todayStr;
    } else if (period === 'weekly') {
      matches = weekDates.has(att.date);
    } else {
      matches = att.date.startsWith(currentMonth);
    }
    if (matches) {
      totalCoinsDistributed += att.coinsAwarded;
      userCoinMap.set(att.userId, (userCoinMap.get(att.userId) ?? 0) + att.coinsAwarded);
    }
  }

  const entries = store.users
    .map((u) => ({
      userId: u.id,
      name: u.name,
      address: u.address,
      photoUrl: u.photoUrl,
      coins: userCoinMap.get(u.id) ?? 0,
      totalCoins: u.totalCoins,
    }))
    .filter((entry) => entry.coins > 0)
    .sort((a, b) => b.coins - a.coins || b.totalCoins - a.totalCoins || a.name.localeCompare(b.name))
    .map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));

  return {
    period,
    today: todayStr,
    totalParticipants: entries.length,
    totalCoinsDistributed,
    entries,
    topWinner: entries[0] ?? null,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Serve uploaded files safely
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    })
  );

  // Live SSE endpoint
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, today: getISTDateString(0) })}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Verified Firebase media/PDF upload endpoint
  app.post('/api/media/upload', requireFirebaseUser, upload.single('file'), (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a valid photo, video, or PDF file.' });
      return;
    }
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const mediaType: 'photo' | 'video' | 'pdf' =
      ext === '.pdf' || mime === 'application/pdf'
        ? 'pdf'
        : mime.startsWith('video/') || ['.mp4', '.webm', '.mov', '.m4v'].includes(ext)
          ? 'video'
          : 'photo';

    res.status(201).json({
      url: `/uploads/${file.filename}`,
      fileName: file.originalname || file.filename,
      mediaType,
    });
  });

  // Bootstrap endpoint for initial public state
  app.get('/api/bootstrap', (_req, res) => {
    const today = getISTDateString(0);
    const dailyLeaderboard = buildLeaderboard('daily');
    res.json({
      today,
      dates: getLast4Dates(),
      readings: [...store.readings].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      achievements: [...store.achievements].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      topWinner: dailyLeaderboard.topWinner,
      dailyLeaderboard,
    });
  });

  // Admin auth status
  app.get('/api/admin/status', (req, res) => {
    const envCreds = getEnvAdminCreds();
    const isConfigured = Boolean(envCreds || store.adminCredential);
    const payload = verifyToken(extractBearer(req));
    res.json({
      isConfigured,
      usesEnvSecret: Boolean(envCreds),
      isAdmin: Boolean(payload && payload.role === 'admin'),
    });
  });

  // One-time admin initialization when env vars aren't configured yet
  app.post('/api/admin/claim', async (req, res) => {
    const envCreds = getEnvAdminCreds();
    if (envCreds || store.adminCredential) {
      res.status(403).json({ error: 'Admin account is already initialized. Please log in.' });
      return;
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!username || !password || username.length > 64 || password.length > 128) {
      res.status(400).json({ error: 'Valid username and password are required.' });
      return;
    }
    const { hash, salt } = hashPassword(password);
    store.adminCredential = {
      username,
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    };
    await persistStore();
    const token = signToken({ role: 'admin', sub: username });
    res.json({ token, username });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envCreds = getEnvAdminCreds();
    if (envCreds) {
      const okUser = safeCompareStrings(username.toLowerCase(), envCreds.username.toLowerCase());
      const okPass = safeCompareStrings(password, envCreds.password);
      if (!okUser || !okPass) {
        res.status(401).json({ error: 'Invalid admin username or password.' });
        return;
      }
      const token = signToken({ role: 'admin', sub: envCreds.username });
      res.json({ token, username: envCreds.username });
      return;
    }

    if (!store.adminCredential) {
      res.status(409).json({ error: 'Admin account needs one-time initialization first.' });
      return;
    }

    const okUser = safeCompareStrings(
      username.toLowerCase(),
      store.adminCredential.username.toLowerCase()
    );
    const { hash } = hashPassword(password, store.adminCredential.salt);
    const okPass = safeCompareStrings(hash, store.adminCredential.passwordHash);
    if (!okUser || !okPass) {
      res.status(401).json({ error: 'Invalid admin username or password.' });
      return;
    }

    const token = signToken({ role: 'admin', sub: store.adminCredential.username });
    res.json({ token, username: store.adminCredential.username });
  });

  // Public user sign-in / account lookup by Name + Address
  app.post('/api/users/signin', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
    if (!name || !address || name.length > 100 || address.length > 200) {
      res.status(400).json({ error: 'Please enter both your Name and Address.' });
      return;
    }

    const normalizedKey = `${name.toLowerCase().replace(/\s+/g, ' ')}::${address
      .toLowerCase()
      .replace(/\s+/g, ' ')}`;

    let user = store.users.find((u) => u.normalizedKey === normalizedKey);
    let isNew = false;

    if (!user) {
      user = {
        id: crypto.randomUUID(),
        name,
        address,
        normalizedKey,
        photoUrl: null,
        totalCoins: 0,
        createdAt: new Date().toISOString(),
      };
      store.users.push(user);
      await persistStore();
      isNew = true;
    }

    const token = signToken({ role: 'user', sub: user.id });
    const userAttempts = store.attempts.filter((a) => a.userId === user.id);
    const todayStr = getISTDateString(0);
    const todayCoins = userAttempts
      .filter((a) => a.date === todayStr)
      .reduce((acc, a) => acc + a.coinsAwarded, 0);

    res.json({
      token,
      isNew,
      user: {
        id: user.id,
        name: user.name,
        address: user.address,
        photoUrl: user.photoUrl,
        totalCoins: user.totalCoins,
        todayCoins,
      },
      attempts: userAttempts.map((a) => ({
        questionId: a.questionId,
        isCorrect: a.isCorrect,
        coinsAwarded: a.coinsAwarded,
        selectedIndex: a.selectedIndex,
      })),
    });
  });

  // Fetch current user profile & attempts
  app.get('/api/users/me', requireUser, (req: AuthenticatedRequest, res) => {
    const user = store.users.find((u) => u.id === req.userId)!;
    const userAttempts = store.attempts.filter((a) => a.userId === user.id);
    const todayStr = getISTDateString(0);
    const todayCoins = userAttempts
      .filter((a) => a.date === todayStr)
      .reduce((acc, a) => acc + a.coinsAwarded, 0);

    res.json({
      user: {
        id: user.id,
        name: user.name,
        address: user.address,
        photoUrl: user.photoUrl,
        totalCoins: user.totalCoins,
        todayCoins,
      },
      attempts: userAttempts.map((a) => ({
        questionId: a.questionId,
        isCorrect: a.isCorrect,
        coinsAwarded: a.coinsAwarded,
        selectedIndex: a.selectedIndex,
      })),
    });
  });

  // Upload or update user profile photo
  app.post(
    '/api/users/photo',
    requireUser,
    upload.single('photo'),
    async (req: AuthenticatedRequest, res) => {
      const user = store.users.find((u) => u.id === req.userId)!;
      if (!req.file) {
        res.status(400).json({ error: 'Please select an image file.' });
        return;
      }
      if (!req.file.mimetype.startsWith('image/')) {
        deleteUploadFileIfOwned(`/uploads/${req.file.filename}`);
        res.status(400).json({ error: 'Profile photo must be an image.' });
        return;
      }
      const oldPhoto = user.photoUrl;
      user.photoUrl = `/uploads/${req.file.filename}`;
      await persistStore();
      deleteUploadFileIfOwned(oldPhoto);
      broadcastEvent('leaderboard_updated');
      res.json({ photoUrl: user.photoUrl });
    }
  );

  // Reading routes
  app.get('/api/readings', (_req, res) => {
    res.json({
      readings: [...store.readings].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  });

  app.post(
    '/api/admin/readings',
    requireAdmin,
    upload.fields([
      { name: 'pdf', maxCount: 1 },
      { name: 'cover', maxCount: 1 },
    ]),
    async (req, res) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const pdfFile = files?.pdf?.[0];
      const coverFile = files?.cover?.[0];

      const category = req.body?.category === 'stories' ? 'stories' : 'magazine';
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const author = typeof req.body?.author === 'string' ? req.body.author.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const contentText = typeof req.body?.contentText === 'string' ? req.body.contentText.trim() : '';

      if (!title) {
        if (pdfFile) deleteUploadFileIfOwned(`/uploads/${pdfFile.filename}`);
        if (coverFile) deleteUploadFileIfOwned(`/uploads/${coverFile.filename}`);
        res.status(400).json({ error: 'Title is required.' });
        return;
      }

      if (!pdfFile && !contentText && !description) {
        if (coverFile) deleteUploadFileIfOwned(`/uploads/${coverFile.filename}`);
        res.status(400).json({ error: 'Please upload a PDF or provide reading text.' });
        return;
      }

      const item: ReadingItem = {
        id: crypto.randomUUID(),
        category,
        title,
        author: author || 'AL ANWAR Editorial',
        description,
        contentText,
        pdfUrl: pdfFile ? `/uploads/${pdfFile.filename}` : null,
        pdfName: pdfFile ? pdfFile.originalname : null,
        coverUrl: coverFile ? `/uploads/${coverFile.filename}` : null,
        createdAt: new Date().toISOString(),
      };

      store.readings.push(item);
      await persistStore();
      broadcastEvent('reading_updated', { item });
      res.status(201).json({ item });
    }
  );

  app.delete('/api/admin/readings/:id', requireAdmin, async (req, res) => {
    const idx = store.readings.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Reading item not found.' });
      return;
    }
    const [removed] = store.readings.splice(idx, 1);
    deleteUploadFileIfOwned(removed.pdfUrl);
    deleteUploadFileIfOwned(removed.coverUrl);
    await persistStore();
    broadcastEvent('reading_updated');
    res.json({ ok: true });
  });

  // Achievements routes (uploaded order = chronological ascending)
  app.get('/api/achievements', (_req, res) => {
    res.json({
      achievements: [...store.achievements].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    });
  });

  app.post('/api/admin/achievements', requireAdmin, upload.single('media'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Please upload a photo or video file.' });
      return;
    }
    const isVideo =
      req.file.mimetype.startsWith('video/') ||
      ['.mp4', '.webm', '.mov', '.m4v'].includes(path.extname(req.file.filename).toLowerCase());
    const isImage = req.file.mimetype.startsWith('image/');

    if (!isVideo && !isImage) {
      deleteUploadFileIfOwned(`/uploads/${req.file.filename}`);
      res.status(400).json({ error: 'Only photo or video files are allowed in Achievements.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';

    const item: AchievementItem = {
      id: crypto.randomUUID(),
      mediaType: isVideo ? 'video' : 'photo',
      mediaUrl: `/uploads/${req.file.filename}`,
      fileName: req.file.originalname || req.file.filename,
      title: title || (isVideo ? 'Student Achievement Video' : 'Student Achievement Photo'),
      caption,
      createdAt: new Date().toISOString(),
    };

    store.achievements.push(item);
    await persistStore();
    broadcastEvent('achievements_updated', { item });
    res.status(201).json({ item });
  });

  app.delete('/api/admin/achievements/:id', requireAdmin, async (req, res) => {
    const idx = store.achievements.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Achievement not found.' });
      return;
    }
    const [removed] = store.achievements.splice(idx, 1);
    deleteUploadFileIfOwned(removed.mediaUrl);
    await persistStore();
    broadcastEvent('achievements_updated');
    res.json({ ok: true });
  });

  // Public Tasks endpoint (Today + previous 3 days; hides correctIndex)
  app.get('/api/tasks', (req, res) => {
    const dates = getLast4Dates();
    const today = dates[0].date;
    const requestedDate =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : today;

    const questions = store.tasks
      .filter((t) => t.date === requestedDate)
      .sort((a, b) => a.slot - b.slot)
      .map((t) => ({
        id: t.id,
        date: t.date,
        slot: t.slot,
        question: t.question,
        options: t.options,
        coins: t.coins,
      }));

    res.json({
      today,
      selectedDate: requestedDate,
      dates,
      questions,
    });
  });

  // Admin Tasks endpoint (includes correctIndex)
  app.get('/api/admin/tasks', requireAdmin, (req, res) => {
    const dates = getLast4Dates();
    const today = dates[0].date;
    const requestedDate =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : today;

    const questions = store.tasks
      .filter((t) => t.date === requestedDate)
      .sort((a, b) => a.slot - b.slot);

    res.json({ today, selectedDate: requestedDate, dates, questions });
  });

  // Admin create or update a task question in slot 1..10 for a date
  app.post('/api/admin/tasks', requireAdmin, async (req, res) => {
    const date =
      typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
        ? req.body.date
        : getISTDateString(0);
    const slot = Number(req.body?.slot);
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const optionsRaw = Array.isArray(req.body?.options) ? req.body.options : [];
    const correctIndex = Number(req.body?.correctIndex);

    if (!Number.isInteger(slot) || slot < 1 || slot > 10) {
      res.status(400).json({ error: 'Question slot must be between 1 and 10.' });
      return;
    }
    if (!question) {
      res.status(400).json({ error: 'Question text is required.' });
      return;
    }
    if (optionsRaw.length !== 4 || optionsRaw.some((o: unknown) => typeof o !== 'string' || !o.trim())) {
      res.status(400).json({ error: 'All 4 options must be filled in.' });
      return;
    }
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      res.status(400).json({ error: 'Please select which option (A-D) is the correct answer.' });
      return;
    }

    const options: [string, string, string, string] = [
      optionsRaw[0].trim(),
      optionsRaw[1].trim(),
      optionsRaw[2].trim(),
      optionsRaw[3].trim(),
    ];

    const existingIdx = store.tasks.findIndex((t) => t.date === date && t.slot === slot);
    let saved: TaskQuestion;

    if (existingIdx !== -1) {
      saved = {
        ...store.tasks[existingIdx],
        question,
        options,
        correctIndex,
        coins: 10,
      };
      store.tasks[existingIdx] = saved;
    } else {
      saved = {
        id: crypto.randomUUID(),
        date,
        slot,
        question,
        options,
        correctIndex,
        coins: 10,
        createdAt: new Date().toISOString(),
      };
      store.tasks.push(saved);
    }

    await persistStore();
    broadcastEvent('tasks_updated', { date });
    res.status(201).json({ question: saved });
  });

  app.delete('/api/admin/tasks/:id', requireAdmin, async (req, res) => {
    const idx = store.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Task question not found.' });
      return;
    }
    const [removed] = store.tasks.splice(idx, 1);
    await persistStore();
    broadcastEvent('tasks_updated', { date: removed.date });
    res.json({ ok: true });
  });

  // Public attempt submission (first attempt earns 10 coins if correct; retries work for practice with 0 extra coins)
  app.post('/api/tasks/:id/attempt', requireUser, async (req: AuthenticatedRequest, res) => {
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    const selectedIndex = Number(req.body?.selectedIndex);
    if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
      res.status(400).json({ error: 'Invalid option selected.' });
      return;
    }

    const user = store.users.find((u) => u.id === req.userId)!;
    const isCorrect = selectedIndex === task.correctIndex;
    const existingAttempt = store.attempts.find(
      (a) => a.userId === user.id && a.questionId === task.id
    );

    if (existingAttempt) {
      res.json({
        isCorrect,
        correctIndex: task.correctIndex,
        coinsAwarded: 0,
        alreadyCompleted: true,
        firstAttemptCoins: existingAttempt.coinsAwarded,
        totalCoins: user.totalCoins,
      });
      return;
    }

    const coinsAwarded = isCorrect ? task.coins : 0;
    const attempt: TaskAttempt = {
      id: crypto.randomUUID(),
      userId: user.id,
      questionId: task.id,
      date: task.date,
      slot: task.slot,
      selectedIndex,
      isCorrect,
      coinsAwarded,
      createdAt: new Date().toISOString(),
    };

    store.attempts.push(attempt);
    if (coinsAwarded > 0) {
      user.totalCoins += coinsAwarded;
    }
    await persistStore();

    if (coinsAwarded > 0) {
      broadcastEvent('leaderboard_updated', { userId: user.id, date: task.date });
    }

    const todayStr = getISTDateString(0);
    const todayCoins = store.attempts
      .filter((a) => a.userId === user.id && a.date === todayStr)
      .reduce((acc, a) => acc + a.coinsAwarded, 0);

    res.json({
      isCorrect,
      correctIndex: task.correctIndex,
      coinsAwarded,
      alreadyCompleted: false,
      firstAttemptCoins: coinsAwarded,
      totalCoins: user.totalCoins,
      todayCoins,
    });
  });

  // Leaderboard endpoint
  app.get('/api/leaderboard', (req, res) => {
    const rawPeriod = req.query.period;
    const period: 'daily' | 'weekly' | 'monthly' =
      rawPeriod === 'weekly' || rawPeriod === 'monthly' ? rawPeriod : 'daily';
    res.json(buildLeaderboard(period));
  });

  // Error handler for Multer & API
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(400).json({ error: err.message || 'Request failed.' });
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AL ANWAR server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser'); // ✅ ADDED
const logger = require('./config/logger');
const requestLogger = require('./middleware/requestLogger');

dotenv.config();
require('./config/database');

const app = express();

// 🔐 IMPORT AUTH + RBAC
const auth = require('./middleware/auth');
const roleMiddleware = require('./middleware/roleMiddleware');

// ================= SECURITY =================

// ✅ Helmet already present – good practice
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "https://cdn.socket.io",
          "https://cdn.sheetjs.com",
          "https://cdnjs.cloudflare.com",
          "https://cdn.jsdelivr.net",
        ],
        connectSrc: [
          "'self'",
          "ws://localhost:3000",
          "http://localhost:3000",
          "https://cdn.socket.io",
        ],
        imgSrc: ["'self'", "data:"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrcAttr: ["'none'"],
      },
    },
  })
);

// ================= RATE LIMITING =================

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(limiter);

// ================= DOCS =================

const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// ================= MIDDLEWARE =================

// ✅ CORS FIX (COOKIE SUPPORT ENABLED)
app.use(
  cors({
    origin: "http://localhost:3000", // frontend origin
    credentials: true,              // ✅ REQUIRED for HTTP-only cookies
  })
);

// ✅ JSON parsing
app.use(express.json());

// ✅ COOKIE PARSER (JWT now read from cookies)
app.use(cookieParser());

// ✅ Request logger
app.use(requestLogger);

logger.info('✓ Express app initialized with secure cookie-based auth');

// ================= ROUTES =================

// 🔓 PUBLIC AUTH ROUTES
// JWT is now sent via HTTP-only cookies (not localStorage)
app.use('/api/auth', require('./routes/auth'));

// 🔐 EXPORT → organizer + admin
app.use(
  '/api/export',
  auth, // ✅ reads token from cookies now
  roleMiddleware('organizer', 'admin'),
  require('./routes/export')
);

// 🔐 ANALYTICS → admin only
app.use(
  '/api/analytics',
  auth,
  roleMiddleware('admin'),
  require('./routes/analytics')
);

// 🔐 COMPETITION → user + organizer + admin
app.use(
  '/api',
  auth,
  roleMiddleware('user', 'organizer', 'admin'),
  require('./routes/competition')
);

// ================= STATIC FILES =================

app.use(express.static(path.join(__dirname, './public')));

// ================= PAGES =================

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, './public/participant.html'));
});

app.get('/organizer', (req, res) => {
  res.sendFile(path.join(__dirname, './public/organizer.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, './public/login.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, './public/register.html'));
});

app.get('/analytics', (req, res) => {
  res.sendFile(path.join(__dirname, './public/analytics.html'));
});

module.exports = app;

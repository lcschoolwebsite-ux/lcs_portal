require("dotenv").config();
const express   = require("express");
const cors      = require("cors");
const http      = require("http");
const helmet    = require("helmet");
const mongoose  = require("mongoose");
const mongoSanitize = require("express-mongo-sanitize");
const { rateLimit } = require("express-rate-limit");
const compression = require("compression");
const connectDB = require("./config/db");
const { initSocket } = require("./utils/socket");

const app = express();
app.set("trust proxy", 1);
const server = http.createServer(app);

const frontendOrigins = [
  process.env.FRONTEND_ORIGIN,
  process.env.CAPACITOR_SERVER_URL,
  process.env.CLIENT_URL,
  "https://portal.lorettocentralschool.edu.in",
  "https://lorettocentralschool.edu.in",
  "https://lcs-portal.pages.dev",
  "capacitor://localhost",
  "ionic://localhost",
  "app://localhost",
  "http://localhost",
  "http://localhost:5173",
  "http://localhost:3000",
  "https://localhost",
  "https://localhost:5173",
  "https://localhost:3000"
].filter(Boolean);

const localhostOriginPattern = /^(https?|capacitor|ionic|app):\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/;

mongoose.set("strictQuery", true);

// Enable gzip compression
app.use(compression());

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or Postman)
    if (!origin) return callback(null, true);
    
    // Check if origin is in allowed list
    if (frontendOrigins.indexOf(origin) !== -1 || localhostOriginPattern.test(origin)) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked origin: ${origin}`);
      callback(new Error(`Not allowed by CORS: ${origin}`));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
}));
app.options("*", cors());
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(mongoSanitize());
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false
}));

app.get("/health", (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  res.status(databaseConnected ? 200 : 503).json({
    status: databaseConnected ? "ok" : "database_unavailable",
    database: databaseConnected ? "connected" : "disconnected"
  });
});

app.use("/api", require("./routes/index"));
app.use("/api/push", require("./routes/push"));

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: err.message });
});

initSocket(server);

server.listen(process.env.PORT || 5000, () => {
  console.log(`🚀 Server on port ${process.env.PORT || 5000}`);
  connectDB().catch(err => {
    console.error(`❌ MongoDB initialization failed: ${err.message}`);
  });
});

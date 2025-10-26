const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const pinoHttp = require('pino-http');

const config = require('./config');
const logger = require('./logger');
const responseFormatter = require('./middleware/responseFormatter');
const errorHandler = require('./middleware/errorHandler');
const notFoundHandler = require('./middleware/notFoundHandler');
const routes = require('./routes');
const healthRouter = require('./routes/health');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

const corsWhitelist = config.cors.whitelist;

const corsOptions = {
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    if (corsWhitelist.length === 0 || corsWhitelist.includes('*') || corsWhitelist.includes(origin)) {
      return callback(null, true);
    }

    const error = new Error('Not allowed by CORS');
    error.status = 403;
    return callback(error);
  },
  credentials: true
};

app.use(
  pinoHttp({
    logger,
    autoLogging: {
      ignore: (req) => req.url.includes('/health')
    }
  })
);
app.use(helmet());
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: config.requestBodyLimit }));
app.use(express.urlencoded({ extended: true, limit: config.requestBodyLimit }));
app.use(cookieParser());
app.use(compression());
app.use(responseFormatter);

const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.fail('Too many requests, please try again later.', 429)
});

app.use(limiter);

app.get('/', (req, res) => res.success({ status: 'ok' }, 'API is running'));
app.use('/health', healthRouter);
app.use('/api', routes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

const { Router } = require('express');
const rateLimit = require('express-rate-limit');

const config = require('../config');
const validateResource = require('../middleware/validateResource');
const authController = require('../controllers/authController');
const { signupSchema, loginSchema, passwordResetRequestSchema } = require('../validation/authSchemas');

const router = Router();

const authLimiter = rateLimit({
  windowMs: config.auth.rateLimit.windowMs,
  max: config.auth.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.fail('Too many authentication requests. Please try again later.', 429)
});

router.use(authLimiter);

router.post('/signup', validateResource({ body: signupSchema }), authController.signup);
router.post('/login', validateResource({ body: loginSchema }), authController.login);
router.post('/logout', authController.logout);
router.post('/refresh', authController.refresh);
router.post(
  '/forgot-password',
  validateResource({ body: passwordResetRequestSchema }),
  authController.requestPasswordReset
);

module.exports = router;

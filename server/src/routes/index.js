const { Router } = require('express');

const healthRouter = require('./health');
const authRouter = require('./auth');
const protectedRouter = require('./protected');

const router = Router();

router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/protected', protectedRouter);

module.exports = router;

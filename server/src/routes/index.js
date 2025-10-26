const { Router } = require('express');

const healthRouter = require('./health');
const authRouter = require('./auth');
const protectedRouter = require('./protected');
const jobsRouter = require('./jobs');

const router = Router();

router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/protected', protectedRouter);
router.use('/jobs', jobsRouter);

module.exports = router;

const { Router } = require('express');

const { authenticate } = require('../middleware/auth');
const validateResource = require('../middleware/validateResource');
const jobController = require('../controllers/jobController');
const { createJobSchema } = require('../validation/jobSchemas');
const { ensureRegistered } = require('../jobs/jobRegistry');

ensureRegistered();

const router = Router();

router.post('/', authenticate, validateResource({ body: createJobSchema }), jobController.createJob);
router.get('/', authenticate, jobController.listJobs);
router.get('/:jobId/events', authenticate, jobController.streamJobEvents);
router.get('/:jobId', authenticate, jobController.getJobById);
router.delete('/:jobId', authenticate, jobController.cancelJob);

module.exports = router;

const { Router } = require('express');

const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = Router();

router.get('/', authenticate, (req, res) => {
  res.success({ user: req.user }, 'Protected resource accessed');
});

router.get('/admin', authenticate, authorizeRoles('admin'), (req, res) => {
  res.success({ user: req.user }, 'Admin resource accessed');
});

module.exports = router;

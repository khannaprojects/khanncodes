const { Router } = require('express');

const router = Router();

router.get('/', (req, res) =>
  res.success(
    {
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    },
    'Service is healthy'
  )
);

module.exports = router;

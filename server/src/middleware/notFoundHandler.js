const notFoundHandler = (req, res) => {
  res.fail(`Route ${req.originalUrl} not found`, 404);
};

module.exports = notFoundHandler;

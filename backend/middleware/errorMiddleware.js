const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  res.status(404);
  next(error);
};

const errorHandler = (err, req, res, next) => {
  const inputError = ["ValidationError", "CastError", "SyntaxError"].includes(err.name);
  const statusCode = res.statusCode !== 200 ? res.statusCode :
    ["JsonWebTokenError", "TokenExpiredError"].includes(err.name) ? 401 :
    inputError ? 400 : err.code === 11000 ? 409 : 500;

  res.status(statusCode).json({
    success: false,
    message: err.message || "Server Error",
    stack: process.env.NODE_ENV === "production" ? null : err.stack,
  });
};

module.exports = {
  notFound,
  errorHandler,
};
const { rateLimit } = require("express-rate-limit");
const makeLimiter = (limit) => rateLimit({
  windowMs: 15 * 60 * 1000, limit, standardHeaders: "draft-7", legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Try again later." },
});
module.exports = { loginLimit: makeLimiter(20), sendLimit: makeLimiter(5), verifyLimit: makeLimiter(10) };

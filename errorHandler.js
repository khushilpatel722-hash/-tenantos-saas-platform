export function errorHandler(error, req, res, next) {
  console.error(error);
  if (res.headersSent) return next(error);
  if (error?.code === 11000) {
    return res.status(409).json({ message: "A record with this value already exists." });
  }
  if (error?.name === "ValidationError") {
    return res.status(400).json({ message: "Validation failed.", details: error.message });
  }
  return res.status(500).json({
    message: process.env.NODE_ENV === "production" ? "An unexpected error occurred." : error.message
  });
}

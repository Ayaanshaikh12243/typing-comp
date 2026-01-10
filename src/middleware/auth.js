const jwt = require("jsonwebtoken");
const User = require("../models/User"); // 🔁 common user model
const logger = require("../config/logger");

const auth = async (req, res, next) => {
  try {
    const authHeader = req.header("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "No authentication token provided",
      });
    }

    const token = authHeader.replace("Bearer ", "");

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "fallback_secret_key_change_in_production"
    );

    // decoded = { id, role }
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    // 🔑 RBAC ke liye common object
    req.user = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError") {
      logger.warn("Invalid token attempt");
      return res.status(401).json({ message: "Invalid token" });
    }

    if (error.name === "TokenExpiredError") {
      logger.warn("Expired token attempt");
      return res.status(401).json({ message: "Token expired" });
    }

    logger.error("Auth middleware error:", error);
    return res.status(401).json({
      message: "Authentication failed",
    });
  }
};

module.exports = auth;

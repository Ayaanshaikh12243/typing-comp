const logger = require("../config/logger");

/**
 * Role-Based Access Control Middleware
 * @param  {...string} allowedRoles
 */
const roleMiddleware = (...allowedRoles) => {
  return (req, res, next) => {
    try {
      // auth.js se aata hai
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "User not authenticated",
        });
      }

      const userRole = req.user.role;

      if (!allowedRoles.includes(userRole)) {
        logger.warn(
          `RBAC blocked: role=${userRole}, allowed=${allowedRoles.join(",")}`
        );

        return res.status(403).json({
          success: false,
          message: "Access denied: insufficient permissions",
        });
      }

      next();
    } catch (error) {
      logger.error("Role middleware error:", error);
      return res.status(500).json({
        success: false,
        message: "Authorization failed",
      });
    }
  };
};

module.exports = roleMiddleware;

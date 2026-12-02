
import jwt from "jsonwebtoken";
import crypto from "node:crypto";

const ACCESS_TOKEN_EXPIRY =
    process.env.ACCESS_TOKEN_EXPIRES_IN || "15m";

const REFRESH_TOKEN_DAYS = Number(
    process.env.REFRESH_TOKEN_EXPIRES_DAYS || 7
);

// Generate short-lived JWT access token
export function generateAccessToken(user) {
    return jwt.sign(
        {
            sub: user.id,
        },
        process.env.JWT_ACCESS_SECRET,
        {
            expiresIn: ACCESS_TOKEN_EXPIRY,
            issuer: "ecommerce-api",
            audience: "ecommerce-client",
        }
    );
}

// Generate cryptographically secure refresh token
export function generateRefreshToken() {
    return crypto.randomBytes(64).toString("hex");
}

// Store only the SHA-256 hash in PostgreSQL
export function hashRefreshToken(token) {
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
}

// Calculate refresh-token expiry
export function getRefreshTokenExpiry() {
    return new Date(
        Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
    );
}

// Verify access JWT
export function verifyAccessToken(token) {
    return jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
        issuer: "ecommerce-api",
        audience: "ecommerce-client",
    });
}

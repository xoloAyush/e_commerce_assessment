
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";

import prisma from "../config/prisma.js";

import {
    generateAccessToken,
    generateRefreshToken,
    hashRefreshToken,
    getRefreshTokenExpiry,
} from "./token.service.js";
import AppError from "../utils/AppError.js";

// Create a new refresh-token session.
async function createSession(tx, userId) {
    const refreshToken = generateRefreshToken();
    const tokenHash = hashRefreshToken(refreshToken);
    const familyId = randomUUID();

    await tx.refreshToken.create({
        data: {
            tokenHash,
            familyId,
            userId,
            expiresAt: getRefreshTokenExpiry(),
        },
    });

    return refreshToken;
}

// Remove sensitive fields before returning a user.
function publicUser(user) {
    const { passwordHash, ...safeUser } = user;
    return safeUser;
}

// REGISTER
export async function registerUser({ name, email, password }) {
    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
    });

    if (existingUser) {
        throw new Error("Email is already registered");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
            data: {
                name: name.trim(),
                email: normalizedEmail,
                passwordHash,
                cart: { create: {} },
                wishlist: { create: {} },
            },
        });

        const refreshToken = await createSession(tx, user.id);

        return { user, refreshToken };
    });

    return {
        user: publicUser(result.user),
        accessToken: generateAccessToken(result.user),
        refreshToken: result.refreshToken,
    };
}

// LOGIN
export async function loginUser({ email, password }) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
    });

    if (!user) {
        throw new AppError("Invalid email or password", 401);
    }

    const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
    );

    if (!passwordMatches) {
        throw new AppError("Invalid email or password", 401);
    }

    const refreshToken = await prisma.$transaction((tx) =>
        createSession(tx, user.id)
    );

    return {
        user: publicUser(user),
        accessToken: generateAccessToken(user),
        refreshToken,
    };
}

// REFRESH ACCESS TOKEN + ROTATE REFRESH TOKEN

export async function refreshUserSession(oldRefreshToken) {
    if (!oldRefreshToken) {
        throw new Error("Refresh token is required");
    }

    const oldTokenHash = hashRefreshToken(oldRefreshToken);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
        const storedToken = await tx.refreshToken.findUnique({
            where: { tokenHash: oldTokenHash },
            include: { user: true },
        });

        if (!storedToken) {
            return { error: "Invalid refresh token" };
        }

        // Detect reuse of an already-revoked token.
        if (storedToken.revokedAt) {
            await tx.refreshToken.updateMany({
                where: {
                    familyId: storedToken.familyId,
                    revokedAt: null,
                },
                data: { revokedAt: now },
            });

            return {
                error: "Refresh token reuse detected. Please log in again.",
            };
        }

        if (storedToken.expiresAt <= now) {
            await tx.refreshToken.updateMany({
                where: {
                    id: storedToken.id,
                    revokedAt: null,
                },
                data: { revokedAt: now },
            });

            return {
                error: "Refresh token has expired. Please log in again.",
            };
        }

        const newRefreshToken = generateRefreshToken();
        const newTokenHash = hashRefreshToken(newRefreshToken);

        // Atomically consume the old refresh token.
        const consumed = await tx.refreshToken.updateMany({
            where: {
                id: storedToken.id,
                revokedAt: null,
                expiresAt: { gt: now },
            },
            data: {
                revokedAt: now,
                replacedByTokenHash: newTokenHash,
            },
        });

        if (consumed.count !== 1) {
            return {
                error: "Refresh token is no longer valid. Please log in again.",
            };
        }

        // Save the replacement token in the same session family.
        await tx.refreshToken.create({
            data: {
                tokenHash: newTokenHash,
                familyId: storedToken.familyId,
                userId: storedToken.userId,
                expiresAt: getRefreshTokenExpiry(),
            },
        });

        return {
            user: publicUser(storedToken.user),
            accessToken: generateAccessToken(storedToken.user),
            refreshToken: newRefreshToken,
        };
    });

    // Throw only after the transaction commits.
    if (result.error) {
        throw new Error(result.error);
    }

    return result;
}


// LOGOUT: revoke the session represented by the refresh cookie.
export async function logoutUser(refreshToken) {
    if (!refreshToken) return;

    const tokenHash = hashRefreshToken(refreshToken);

    await prisma.refreshToken.updateMany({
        where: {
            tokenHash,
            revokedAt: null,
        },
        data: {
            revokedAt: new Date(),
        },
    });
}

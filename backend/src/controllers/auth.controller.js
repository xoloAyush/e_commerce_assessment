
import {
    registerUser,
    loginUser,
    refreshUserSession,
    logoutUser,
} from "../services/auth.service.js";

import {
    registerSchema,
    loginSchema,
} from "../validators/auth.validator.js";

import {
    setAuthCookies,
    clearAuthCookies,
} from "../utils/authCookies.js";

// REGISTER
export async function register(req, res, next) {
    try {
        const validation = registerSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid registration data",
                errors: validation.error.flatten(),
            });
        }

        const result = await registerUser(validation.data);

        setAuthCookies(
            res,
            result.accessToken,
            result.refreshToken
        );

        return res.status(201).json({
            success: true,
            message: "Registration successful",
            data: { user: result.user },
        });
    } catch (error) {
        next(error);
    }
}

// LOGIN
export async function login(req, res, next) {
    try {
        const validation = loginSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid login data",
                errors: validation.error.flatten(),
            });
        }

        const result = await loginUser(validation.data);

        setAuthCookies(
            res,
            result.accessToken,
            result.refreshToken
        );

        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: { user: result.user },
        });
    } catch (error) {
        next(error);
    }
}

// REFRESH
export async function refresh(req, res, next) {
    try {
        const oldRefreshToken = req.cookies?.refreshToken;

        const result = await refreshUserSession(oldRefreshToken);

        setAuthCookies(
            res,
            result.accessToken,
            result.refreshToken
        );

        return res.status(200).json({
            success: true,
            message: "Token refreshed successfully",
            data: { user: result.user },
        });
    } catch (error) {
        clearAuthCookies(res);
        next(error);
    }
}

// LOGOUT
export async function logout(req, res, next) {
    try {
        const refreshToken = req.cookies?.refreshToken;

        await logoutUser(refreshToken);

        clearAuthCookies(res);

        return res.status(200).json({
            success: true,
            message: "Logged out successfully",
        });
    } catch (error) {
        next(error);
    }
}

// CURRENT USER
export function getMe(req, res) {
    return res.status(200).json({
        success: true,
        data: { user: req.user },
    });
}

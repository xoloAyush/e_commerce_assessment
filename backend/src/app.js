
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import prisma from "./config/prisma.js";
import authRoutes from "./routes/auth.routes.js";

import {
    notFound,
    errorHandler,
} from "./middleware/error.middleware.js";

const app = express();

// Security headers
app.use(helmet());

// CORS
app.use(
    cors({
        origin: process.env.CLIENT_URL,
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);

// Request parsers
app.use(express.json());
app.use(cookieParser());

// Logging
app.use(morgan("dev"));

// Authentication routes
app.use("/api/auth", authRoutes);

// Health check
app.get("/api/health", async (req, res) => {
    try {
        await prisma.$queryRaw`SELECT 1`;

        return res.status(200).json({
            success: true,
            message: "E-commerce API is running",
            database: "Connected to Neon PostgreSQL",
        });
    } catch (error) {
        console.error("Database health check failed:", error);

        return res.status(503).json({
            success: false,
            message: "Database connection failed",
        });
    }
});

// Error handling MUST be last
app.use(notFound);
app.use(errorHandler);

export default app;

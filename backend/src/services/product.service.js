
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";

// CREATE PRODUCT
export async function createProduct(data, userId) {
    return prisma.product.create({
        data: {
            name: data.name,
            description: data.description,
            price: data.price,
            stock: data.stock,
            category: data.category,
            imageUrl: data.imageUrl,
            publicId: data.publicId,
            ownerId: userId,
        },
    });
}

// GET PRODUCTS WITH SEARCH, FILTER AND PAGINATION
export async function getProducts({
    search,
    category,
    page = 1,
    limit = 10,
}) {
    const skip = (page - 1) * limit;

    const where = {
        status: "ACTIVE",
        ...(category && { category }),
        ...(search && {
            OR: [
                { name: { contains: search, mode: "insensitive" } },
                { description: { contains: search, mode: "insensitive" } },
            ],
        }),
    };

    const [products, total] = await prisma.$transaction([
        prisma.product.findMany({
            where,
            skip,
            take: limit,
            orderBy: { createdAt: "desc" },
            include: {
                owner: {
                    select: { id: true, name: true },
                },
            },
        }),
        prisma.product.count({ where }),
    ]);

    return {
        products,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        },
    };
}

// GET SINGLE PRODUCT
export async function getProductById(productId) {
    const product = await prisma.product.findFirst({
        where: {
            id: productId,
            status: "ACTIVE",
        },
        include: {
            owner: {
                select: { id: true, name: true },
            },
        },
    });

    if (!product) {
        throw new AppError("Product not found", 404);
    }

    return product;
}

// UPDATE PRODUCT
export async function updateProduct(productId, data, user) {
    const product = await prisma.product.findUnique({
        where: { id: productId },
    });

    if (!product) {
        throw new AppError("Product not found", 404);
    }

    if (user.role !== "ADMIN" && product.ownerId !== user.id) {
        throw new AppError("You cannot update this product", 403);
    }

    return prisma.product.update({
        where: { id: productId },
        data: {
            ...(data.name !== undefined && { name: data.name }),
            ...(data.description !== undefined && { description: data.description }),
            ...(data.price !== undefined && { price: data.price }),
            ...(data.stock !== undefined && { stock: data.stock }),
            ...(data.category !== undefined && { category: data.category }),
            ...(data.imageUrl !== undefined && { imageUrl: data.imageUrl }),
            ...(data.publicId !== undefined && { publicId: data.publicId }),
            ...(data.status !== undefined && user.role === "ADMIN" && {
                status: data.status,
            }),
        },
    });
}

// DELETE PRODUCT
export async function deleteProduct(productId, user) {
    const product = await prisma.product.findUnique({
        where: { id: productId },
    });

    if (!product) {
        throw new AppError("Product not found", 404);
    }

    if (user.role !== "ADMIN" && product.ownerId !== user.id) {
        throw new AppError("You cannot delete this product", 403);
    }

    return prisma.product.delete({
        where: { id: productId },
    });
}

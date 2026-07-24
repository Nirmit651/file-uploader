import prisma from "../config/prisma.js";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { s3Client, storageBucket } from "../config/supabaseStorage.js";
import { moveUserFile, parseNullableFolderId, parsePositiveInteger } from "../services/fileMoveService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, "..");
const uploadsRoot = path.join(appRoot, "uploads");

function createObjectKey(userId, originalName) {
    const extension = path.extname(originalName);
    return `users/${userId}/${crypto.randomUUID()}${extension}`;
}

function resolveLocalUploadPath(filePath) {
    if (!filePath) {
        return null;
    }

    const resolvedPath = path.resolve(path.isAbsolute(filePath) ? filePath : path.join(appRoot, filePath));
    const relativeToUploads = path.relative(uploadsRoot, resolvedPath);

    if (relativeToUploads.startsWith("..") || path.isAbsolute(relativeToUploads)) {
        return null;
    }

    return resolvedPath;
}

async function getLocalUploadPath(file) {
    const candidates = [
        file.path,
        file.storedName,
        file.path ? path.join("uploads", file.path) : null,
        file.storedName ? path.join("uploads", file.storedName) : null,
    ];

    for (const candidate of candidates) {
        const resolvedPath = resolveLocalUploadPath(candidate);

        if (!resolvedPath) {
            continue;
        }

        try {
            const stats = await fsp.stat(resolvedPath);

            if (stats.isFile()) {
                return { path: resolvedPath, size: stats.size };
            }
        } catch {
            // Continue to the next candidate or Supabase Storage.
        }
    }

    return null;
}

async function objectBodyToBuffer(body) {
    if (!body) {
        return null;
    }

    if (typeof body.transformToByteArray === "function") {
        const bytes = await body.transformToByteArray();
        return Buffer.from(bytes);
    }

    if (Buffer.isBuffer(body)) {
        return body;
    }

    if (typeof body === "string" || body instanceof Uint8Array) {
        return Buffer.from(body);
    }

    const chunks = [];

    for await (const chunk of body) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    return Buffer.concat(chunks);
}

async function sendFileContent(file, res, disposition) {
    const localUpload = await getLocalUploadPath(file);

    res.type(file.mimeType);

    if (disposition === "attachment") {
        res.attachment(file.originalName);
    } else {
        res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.originalName)}"`);
    }

    if (localUpload) {
        res.setHeader("Content-Length", localUpload.size);
        return fs.createReadStream(localUpload.path).pipe(res);
    }

    const object = await s3Client.send(new GetObjectCommand({
        Bucket: storageBucket,
        Key: file.path,
    }));
    const buffer = await objectBodyToBuffer(object.Body);

    if (!buffer) {
        return res.status(404).send("File not found");
    }

    res.setHeader("Content-Length", buffer.length);
    return res.end(buffer);
}

export async function uploadFile(req, res, next) {
    try {
        if(!req.file) {
            return res.status(400).send("No file uploaded.")
        }

        const folderId = parseNullableFolderId(req.body.folderId);
        const hasSubmittedFolder = req.body.folderId !== undefined && req.body.folderId !== "" && req.body.folderId !== "root";

        if (hasSubmittedFolder && !folderId) {
            return res.status(400).send("Invalid folder ID.");
        }

        if (folderId !== null) {
            const folder = await prisma.folder.findFirst({
                where: {
                    id: folderId,
                    ownerId: req.user.id,
                },
            });

            if (!folder) {
                return res.status(404).send("Folder not found.");
            }
        }

        const objectKey = createObjectKey(req.user.id, req.file.originalname);

        await s3Client.send(new PutObjectCommand({
            Bucket: storageBucket,
            Key: objectKey,
            Body: req.file.buffer,
            ContentType: req.file.mimetype,
        }));

        await prisma.file.create({
            data: {
                originalName: req.file.originalname,
                storedName: objectKey,
                path: objectKey,
                mimeType: req.file.mimetype,
                size: req.file.size,
                ownerId: req.user.id,
                folderId,
            }
        })
        return res.redirect(folderId ? `/folders/${folderId}?notice=uploaded` : "/viewFiles?notice=uploaded");
    } catch (error) {
        return next(error);
    }
}

export async function renderFiles(req, res, next) {
    try {
        const [files, folders] = await Promise.all([
            prisma.file.findMany({
                where: {
                    ownerId: req.user.id,
                },
                orderBy: {
                createdAt: "desc",
                },
            }),
            prisma.folder.findMany({
                where: {
                    ownerId: req.user.id
                },
                include: {
                    _count: {
                        select: {
                            files: true,
                        },
                    },
                },
                orderBy: {
                name: "asc",
                },
            })
        ]);

        res.render("viewFiles", {
            files,
            folders,
            currentFolder: null,
            notice: req.query.notice,
        });
    } catch (error) {
        return next(error)
    } 
}

export async function renderFileDetails(req, res, next) {
    try {
        const fileId = Number(req.params.fileId);

        if (!Number.isInteger(fileId)) {
            return res.status(404).send("File not found.");
        }

        const file = await prisma.file.findFirst({
            where: {
                id: fileId,
                ownerId: req.user.id,
            },
            include: {
                folder: true,
            },
        })

        if (!file) {
            return res.status(404).send("File not found.");
        }

        const folders = await prisma.folder.findMany({
            where: {
                ownerId: req.user.id,
            },
            include: {
                _count: {
                    select: {
                        files: true,
                    },
                },
            },
            orderBy: {
                name: "asc",
            },
        });

        return res.render("fileDetails", {
            file,
            folders,
            currentFolder: file.folder,
            notice: req.query.notice,
        });

    } catch (error) {
        return next(error)
    }
}

export async function downloadFile(req, res, next) {
    try {
        const fileId = Number(req.params.fileId);

        if (!Number.isInteger(fileId)) {
            return res.status(404).send("File not found.");
        }

        const file = await prisma.file.findFirst({
            where: {
                id: fileId,
                ownerId: req.user.id,
            }
        })

        if (!file) {
            return res.status(404).send("File not found.");
        }

        return sendFileContent(file, res, "attachment");
    } catch (error) {
        if (error.name === "NoSuchKey" || error.$metadata?.httpStatusCode === 404) {
            return res.status(404).send("File not found");
        }

        return next(error);
    }
}

export async function previewFile(req, res, next) {
    try {
        const fileId = Number(req.params.fileId);

        if (!Number.isInteger(fileId)) {
            return res.status(404).send("File not found.");
        }

        const file = await prisma.file.findFirst({
            where: {
                id: fileId,
                ownerId: req.user.id,
            }
        })

        if (!file) {
            return res.status(404).send("File not found.");
        }

        return sendFileContent(file, res, "inline");
    } catch (error) {
        if (error.name === "NoSuchKey" || error.$metadata?.httpStatusCode === 404) {
            return res.status(404).send("File not found");
        }

        return next(error);
    }
}

export async function moveFile(req, res, next) {
    try {
        const result = await moveUserFile({
            prisma,
            userId: req.user.id,
            fileId: req.params.fileId,
            folderId: req.body.folderId,
        });

        if (!result.ok) {
            if (req.accepts("json")) {
                return res.status(result.status).json({ error: result.message });
            }

            return res.status(result.status).send(result.message);
        }

        if (req.accepts("json")) {
            return res.json({
                message: result.message,
                file: result.file,
            });
        }

        return res.redirect(result.file.folderId ? `/folders/${result.file.folderId}?notice=moved` : "/viewFiles?notice=moved");
    } catch (error) {
        return next(error);
    }
}

export async function deleteFile(req, res, next) {
    try {
        const fileId = parsePositiveInteger(req.params.fileId);

        if (!fileId) {
            return res.status(404).send("File not found.");
        }

        const file = await prisma.file.findFirst({
            where: {
                id: fileId,
                ownerId: req.user.id,
            },
        });

        if (!file) {
            return res.status(404).send("File not found.");
        }

        await s3Client.send(new DeleteObjectCommand({
            Bucket: storageBucket,
            Key: file.path,
        }));

        await prisma.file.delete({
            where: {
                id: file.id,
            },
        });

        return res.redirect(file.folderId ? `/folders/${file.folderId}?notice=fileDeleted` : "/viewFiles?notice=fileDeleted");
    } catch (error) {
        return next(error);
    }
}

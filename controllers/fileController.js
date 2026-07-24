import prisma from "../config/prisma.js";
import path from "node:path";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { s3Client, storageBucket } from "../config/supabaseStorage.js";
import { moveUserFile, parseNullableFolderId, parsePositiveInteger } from "../services/fileMoveService.js";

function createObjectKey(userId, originalName) {
    const extension = path.extname(originalName);
    return `users/${userId}/${crypto.randomUUID()}${extension}`;
}

async function sendObjectBody(body, res) {
    if (!body) {
        return res.status(404).send("File not found");
    }

    if (typeof body.pipe === "function") {
        return body.pipe(res);
    }

    if (typeof body.transformToWebStream === "function") {
        return Readable.fromWeb(body.transformToWebStream()).pipe(res);
    }

    if (typeof body.transformToByteArray === "function") {
        const bytes = await body.transformToByteArray();
        return res.end(Buffer.from(bytes));
    }

    return res.end(body);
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

        const object = await s3Client.send(new GetObjectCommand({
            Bucket: storageBucket,
            Key: file.path,
        }));

        res.attachment(file.originalName);
        res.type(file.mimeType);

        if (object.ContentLength) {
            res.setHeader("Content-Length", object.ContentLength);
        }

        return sendObjectBody(object.Body, res);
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

        const object = await s3Client.send(new GetObjectCommand({
            Bucket: storageBucket,
            Key: file.path,
        }));

        res.type(file.mimeType);
        res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.originalName)}"`);

        if (object.ContentLength) {
            res.setHeader("Content-Length", object.ContentLength);
        }

        return sendObjectBody(object.Body, res);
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

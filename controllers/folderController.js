import prisma from "../config/prisma.js";
import { parsePositiveInteger } from "../services/fileMoveService.js";

export async function createFolder(req, res, next) {
    try {
        const name = req.body.name?.trim();

        if (!name) {
            return res.status(400).send("Folder name cannot be blank.");
        }

        await prisma.folder.create({
            data: {
                name,
                ownerId: req.user.id
            }
        });

        return res.redirect("/viewFiles?notice=folderCreated");
    } catch (error) {
        next(error)
    }
}

export async function renderUpdateForm(req, res, next) {
    try {
        const folderId = Number(req.params.folderId);

        if (!Number.isInteger(folderId)) {
            return res.status(404).send("Folder not found.");
        }

        const folder = await prisma.folder.findFirst({
            where: {
                id: folderId,
                ownerId: req.user.id
            }
        });

        if (!folder) {
            return res.status(404).send("Folder not found.");
        }

        const [files, folders] = await Promise.all([
            prisma.file.findMany({
                where: {
                    ownerId: req.user.id
                },
                orderBy: {
                    createdAt: "desc",
                },
            }),
            prisma.folder.findMany({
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
            }),
        ]);

        return res.render("updateFolder", {
            files,
            folder,
            folders,
            currentFolder: folder,
            notice: req.query.notice,
        });
    } catch (error) {
        return next(error)
    }
}

export async function updateFolder(req, res, next) {
    try {
        const folderId = parsePositiveInteger(req.params.folderId);

        if (!folderId) {
            return res.status(404).send("Folder not found.");
        }

        const folder = await prisma.folder.findFirst({
        where: {
            id: folderId,
            ownerId: req.user.id,
        },
        });

        if (!folder) {
        return res.status(404).send("Folder not found.");
        }

        const submittedFileIds = Array.isArray(req.body.fileIds)
        ? req.body.fileIds
        : req.body.fileIds
            ? [req.body.fileIds]
            : [];

        const selectedIds = submittedFileIds
        .map(Number)
        .filter(Number.isInteger);

        await prisma.$transaction([
        prisma.file.updateMany({
            where: {
            folderId,
            ownerId: req.user.id,
            id: {
                notIn: selectedIds,
            },
            },
            data: {
            folderId: null,
            },
        }),

        prisma.file.updateMany({
            where: {
            id: {
                in: selectedIds,
            },
            ownerId: req.user.id,
            },
            data: {
            folderId,
            },
        }),
        ]);

        return res.redirect(`/folders/${folderId}`);
    } catch (error) {
        return next(error);
    }
}

export async function renderFolder(req, res, next) {
    try {
        const folderId = parsePositiveInteger(req.params.folderId);

        if (!folderId) {
            return res.status(404).send("Folder not found.");
        }

        const folder = await prisma.folder.findFirst({
            where: {
                id: folderId,
                ownerId: req.user.id,
            },
        });

        if (!folder) {
            return res.status(404).send("Folder not found.");
        }

        const [files, folders] = await Promise.all([
            prisma.file.findMany({
                where: {
                    folderId: folderId,
                    ownerId: req.user.id,
                },
                orderBy: {
                    createdAt: "desc",
                },
            }),
            prisma.folder.findMany({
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
            }),
        ]);

        res.render("folderFiles", {
            files,
            folders,
            folder,
            currentFolder: folder,
            notice: req.query.notice,
        })
    } catch (error) {
        next(error)
    }
}

export async function renameFolder(req, res, next) {
    try {
        const folderId = parsePositiveInteger(req.params.folderId);
        const name = req.body.name?.trim();

        if (!folderId) {
            return res.status(404).send("Folder not found.");
        }

        if (!name) {
            return res.status(400).send("Folder name cannot be blank.");
        }

        const folder = await prisma.folder.findFirst({
            where: {
                id: folderId,
                ownerId: req.user.id,
            },
        });

        if (!folder) {
            return res.status(404).send("Folder not found.");
        }

        await prisma.folder.update({
            where: {
                id: folder.id,
            },
            data: {
                name,
            },
        });

        return res.redirect(`/folders/${folder.id}?notice=folderRenamed`);
    } catch (error) {
        return next(error);
    }
}

export async function deleteFolder(req, res, next) {
    try {
        const folderId = parsePositiveInteger(req.params.folderId);

        if (!folderId) {
            return res.status(404).send("Folder not found.");
        }

        const folder = await prisma.folder.findFirst({
            where: {
                id: folderId,
                ownerId: req.user.id,
            },
        });

        if (!folder) {
            return res.status(404).send("Folder not found.");
        }

        await prisma.file.updateMany({
            where: {
                folderId: folder.id,
                ownerId: req.user.id,
            },
            data: {
                folderId: null,
            },
        });

        await prisma.folder.delete({
            where: {
                id: folder.id,
            }
        })

        res.redirect("/viewFiles?notice=folderDeleted")
    } catch (error) {
        next(error)
    }
}

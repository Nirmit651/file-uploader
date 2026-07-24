import { Router } from "express";
import { renderSignup, createUser, renderLogin, validateUser, loginUser, logoutUser } from "../controllers/authController.js";
import { requireAuthentication } from "../middleware/authMiddleware.js";
import upload from "../config/multer.js";
import prisma from "../config/prisma.js";
import { uploadFile, renderFiles, renderFileDetails, downloadFile, previewFile, moveFile, deleteFile } from "../controllers/fileController.js";
import { createFolder, renderFolder, deleteFolder, renderUpdateForm, updateFolder, renameFolder } from "../controllers/folderController.js";

const router = Router();


router.get("/", (req, res) => res.redirect("/login"));

router.get("/login", renderLogin);

router.post( "/login", loginUser);

router.post("/logout", requireAuthentication, logoutUser);

router.get("/signup", renderSignup);

router.post("/signup", validateUser, createUser);

router.get("/viewFiles", requireAuthentication, renderFiles);

router.post("/files/upload", requireAuthentication, upload.single("uploadedFile"), uploadFile);

router.get("/uploadForm", requireAuthentication, async (req, res, next) => {
    try {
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

        res.render("uploadForm", {
            folders,
            currentFolder: null,
            selectedFolderId: req.query.folderId || "",
            notice: req.query.notice,
        })
    } catch (error) {
        next(error);
    }
})

router.get("/files/:fileId/download", requireAuthentication, downloadFile);
router.get("/files/:fileId/preview", requireAuthentication, previewFile);
router.patch("/files/:fileId/move", requireAuthentication, moveFile);
router.post("/files/:fileId/move", requireAuthentication, moveFile);
router.post("/files/:fileId/delete", requireAuthentication, deleteFile);

router.get("/files/:fileId", requireAuthentication, renderFileDetails);

router.get("/folders/delete/:folderId", requireAuthentication, deleteFolder)

router.get("/createFolder", requireAuthentication, async (req, res, next) => {
    try {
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

        res.render("createFolder", {
            folders,
            currentFolder: null,
            notice: req.query.notice,
        })
    } catch (error) {
        next(error);
    }
});

router.post("/createFolder", requireAuthentication, createFolder);

router.get("/folders/:folderId/update", requireAuthentication, renderUpdateForm);
router.post("/folders/:folderId/update", requireAuthentication, updateFolder);
router.post("/folders/:folderId/rename", requireAuthentication, renameFolder);
router.post("/folders/:folderId/delete", requireAuthentication, deleteFolder);

router.get("/folders/:folderId", requireAuthentication, renderFolder);


export default router;

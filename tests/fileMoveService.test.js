import test from "node:test";
import assert from "node:assert/strict";
import { moveUserFile, parseNullableFolderId, parsePositiveInteger } from "../services/fileMoveService.js";

function createFakePrisma() {
    const files = [
        { id: 1, ownerId: 10, folderId: null, originalName: "report.pdf" },
        { id: 2, ownerId: 20, folderId: null, originalName: "notes.txt" },
    ];
    const folders = [
        { id: 5, ownerId: 10, name: "Work" },
        { id: 6, ownerId: 20, name: "Private" },
    ];

    return {
        files,
        folders,
        prisma: {
            file: {
                findFirst: async ({ where }) => files.find((file) => (
                    file.id === where.id && file.ownerId === where.ownerId
                )) || null,
                update: async ({ where, data }) => {
                    const file = files.find((item) => item.id === where.id);
                    Object.assign(file, data);
                    return { ...file };
                },
            },
            folder: {
                findFirst: async ({ where }) => folders.find((folder) => (
                    folder.id === where.id && folder.ownerId === where.ownerId
                )) || null,
            },
        },
    };
}

test("parsePositiveInteger accepts only positive integer IDs", () => {
    assert.equal(parsePositiveInteger("12"), 12);
    assert.equal(parsePositiveInteger(3), 3);
    assert.equal(parsePositiveInteger("0"), null);
    assert.equal(parsePositiveInteger("-1"), null);
    assert.equal(parsePositiveInteger("abc"), null);
});

test("parseNullableFolderId treats blank, root, null, and undefined as root", () => {
    assert.equal(parseNullableFolderId(""), null);
    assert.equal(parseNullableFolderId("root"), null);
    assert.equal(parseNullableFolderId(null), null);
    assert.equal(parseNullableFolderId(undefined), null);
    assert.equal(parseNullableFolderId("5"), 5);
});

test("authenticated users can move their own file to an owned folder", async () => {
    const { prisma, files } = createFakePrisma();

    const result = await moveUserFile({
        prisma,
        userId: 10,
        fileId: "1",
        folderId: "5",
    });

    assert.equal(result.ok, true);
    assert.equal(files[0].folderId, 5);
});

test("moving a file to root sets folderId to null", async () => {
    const { prisma, files } = createFakePrisma();
    files[0].folderId = 5;

    const result = await moveUserFile({
        prisma,
        userId: 10,
        fileId: "1",
        folderId: null,
    });

    assert.equal(result.ok, true);
    assert.equal(files[0].folderId, null);
});

test("users cannot move another user's file", async () => {
    const { prisma, files } = createFakePrisma();

    const result = await moveUserFile({
        prisma,
        userId: 10,
        fileId: "2",
        folderId: "5",
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 404);
    assert.equal(files[1].folderId, null);
});

test("users cannot move a file into another user's folder", async () => {
    const { prisma, files } = createFakePrisma();

    const result = await moveUserFile({
        prisma,
        userId: 10,
        fileId: "1",
        folderId: "6",
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 404);
    assert.equal(files[0].folderId, null);
});

test("invalid file IDs and folder IDs return 400 errors", async () => {
    const { prisma } = createFakePrisma();

    const invalidFile = await moveUserFile({
        prisma,
        userId: 10,
        fileId: "abc",
        folderId: "5",
    });

    const invalidFolder = await moveUserFile({
        prisma,
        userId: 10,
        fileId: "1",
        folderId: "abc",
    });

    assert.equal(invalidFile.ok, false);
    assert.equal(invalidFile.status, 400);
    assert.equal(invalidFolder.ok, false);
    assert.equal(invalidFolder.status, 400);
});

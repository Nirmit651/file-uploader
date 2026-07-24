export function parsePositiveInteger(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function parseNullableFolderId(value) {
  if (value === null || value === undefined || value === "" || value === "root") {
    return null;
  }

  return parsePositiveInteger(value);
}

export async function moveUserFile({ prisma, userId, fileId, folderId }) {
  const parsedFileId = parsePositiveInteger(fileId);

  if (!parsedFileId) {
    return { ok: false, status: 400, message: "Invalid file ID." };
  }

  const parsedFolderId = parseNullableFolderId(folderId);

  if (folderId !== null && folderId !== undefined && folderId !== "" && folderId !== "root" && !parsedFolderId) {
    return { ok: false, status: 400, message: "Invalid folder ID." };
  }

  const file = await prisma.file.findFirst({
    where: {
      id: parsedFileId,
      ownerId: userId,
    },
  });

  if (!file) {
    return { ok: false, status: 404, message: "File not found." };
  }

  if (parsedFolderId !== null) {
    const folder = await prisma.folder.findFirst({
      where: {
        id: parsedFolderId,
        ownerId: userId,
      },
    });

    if (!folder) {
      return { ok: false, status: 404, message: "Folder not found." };
    }
  }

  const movedFile = await prisma.file.update({
    where: {
      id: parsedFileId,
    },
    data: {
      folderId: parsedFolderId,
    },
  });

  return {
    ok: true,
    status: 200,
    file: movedFile,
    message: parsedFolderId === null ? "File moved to My Files." : "File moved to folder.",
  };
}

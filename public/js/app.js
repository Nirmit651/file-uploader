const sidebar = document.querySelector("[data-sidebar]");
const sidebarBackdrop = document.querySelector("[data-sidebar-backdrop]");
const searchInput = document.querySelector("[data-file-search]");
const clearSearchButton = document.querySelector("[data-clear-search]");
const searchBox = searchInput?.closest(".search-box");
const fileGrid = document.querySelector("[data-file-grid]");
const searchEmpty = document.querySelector("[data-search-empty]");
let dragPreview;

function closeSidebar() {
    sidebar?.classList.remove("is-open");
    sidebarBackdrop?.classList.remove("is-open");
}

function openDialog(dialogId) {
    const dialog = document.getElementById(dialogId);
    if (dialog?.showModal) {
        dialog.showModal();
    }
}

function closeOpenMenus() {
    document.querySelectorAll("[data-menu-panel].is-open").forEach((panel) => {
        panel.classList.remove("is-open");
    });
}

function showToast(message, isError = false) {
    const toast = document.createElement("div");
    toast.className = `toast${isError ? " toast-error" : ""}`;
    toast.textContent = message;
    toast.setAttribute("role", "status");
    document.body.append(toast);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    window.setTimeout(() => {
        toast.classList.remove("is-visible");
        window.setTimeout(() => toast.remove(), 180);
    }, 2600);
}

function filterFiles() {
    if (!searchInput || !fileGrid) return;

    const query = searchInput.value.trim().toLowerCase();
    const cards = [...fileGrid.querySelectorAll("[data-file-card]")];
    let visibleCount = 0;

    searchBox?.classList.toggle("has-query", query.length > 0);

    cards.forEach((card) => {
        const matches = card.dataset.fileName.includes(query);
        card.hidden = !matches;
        if (matches) visibleCount += 1;
    });

    if (searchEmpty) {
        searchEmpty.hidden = visibleCount !== 0 || query.length === 0;
    }
}

async function moveFile(fileId, folderId, dropTarget) {
    dropTarget?.classList.add("is-moving");

    const response = await fetch(`/files/${fileId}/move`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        body: JSON.stringify({ folderId: folderId || null }),
    });

    const result = await response.json().catch(() => ({}));
    dropTarget?.classList.remove("is-moving");

    if (!response.ok) {
        throw new Error(result.error || "Could not move file.");
    }

    showToast(result.message || "File moved.");
    window.setTimeout(() => window.location.reload(), 500);
}

sidebarBackdrop?.addEventListener("click", closeSidebar);
searchInput?.addEventListener("input", filterFiles);

clearSearchButton?.addEventListener("click", () => {
    searchInput.value = "";
    filterFiles();
    searchInput.focus();
});

document.addEventListener("click", (event) => {
    const menuButton = event.target.closest("[data-menu-button]");
    const openDialogButton = event.target.closest("[data-open-dialog]");
    const closeDialogButton = event.target.closest("[data-close-dialog]");
    const renameButton = event.target.closest("[data-open-rename-folder]");
    const moveButton = event.target.closest("[data-open-move-file]");

    if (menuButton) {
        event.preventDefault();
        const panel = menuButton.closest(".card-menu")?.querySelector("[data-menu-panel]");
        const wasOpen = panel?.classList.contains("is-open");
        closeOpenMenus();
        panel?.classList.toggle("is-open", !wasOpen);
        return;
    }

    if (!event.target.closest(".card-menu")) {
        closeOpenMenus();
    }

    if (openDialogButton) {
        openDialog(openDialogButton.dataset.openDialog);
    }

    if (closeDialogButton) {
        closeDialogButton.closest("dialog")?.close();
    }

    if (renameButton) {
        const form = document.querySelector("[data-rename-folder-form]");
        const input = document.querySelector("[data-rename-folder-input]");
        form.action = `/folders/${renameButton.dataset.folderId}/rename`;
        input.value = renameButton.dataset.folderName || "";
        openDialog("rename-folder-dialog");
        input.focus();
    }

    if (moveButton) {
        const form = document.querySelector("[data-move-file-form]");
        const fileName = document.querySelector("[data-move-file-name]");
        const select = document.querySelector("[data-move-folder-select]");
        form.action = `/files/${moveButton.dataset.fileId}/move`;
        fileName.textContent = moveButton.dataset.fileName || "";
        select.value = moveButton.dataset.currentFolderId || "";
        openDialog("move-file-dialog");
        select.focus();
    }
});

document.addEventListener("submit", (event) => {
    const confirmMessage = event.target.dataset.confirm;

    if (confirmMessage && !window.confirm(confirmMessage)) {
        event.preventDefault();
        return;
    }

    if (event.target.matches("[data-upload-form]")) {
        const fileInput = event.target.querySelector("[data-file-input]");

        if (!fileInput?.files.length) {
            event.preventDefault();
            showToast("Choose a file before uploading.", true);
            fileInput?.closest("label")?.focus();
            return;
        }

        const button = event.target.querySelector("[data-upload-button]");
        if (button) {
            button.disabled = true;
            button.textContent = "Uploading...";
        }
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    closeOpenMenus();
    closeSidebar();

    if (searchInput?.value) {
        searchInput.value = "";
        filterFiles();
    }
});

document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
            dialog.close();
        }
    });
});

document.querySelectorAll("[data-file-input]").forEach((input) => {
    input.addEventListener("change", () => {
        const label = input.closest("form")?.querySelector("[data-file-label]");
        if (label) {
            label.textContent = input.files[0]?.name || "Choose file";
        }
    });
});

document.querySelectorAll(".upload-dropzone").forEach((dropzone) => {
    const input = dropzone.querySelector("[data-file-input]");

    dropzone.addEventListener("dragover", (event) => {
        if (![...event.dataTransfer.types].includes("Files")) return;
        event.preventDefault();
        dropzone.classList.add("is-drag-over");
    });

    dropzone.addEventListener("dragleave", () => {
        dropzone.classList.remove("is-drag-over");
    });

    dropzone.addEventListener("drop", (event) => {
        if (![...event.dataTransfer.types].includes("Files")) return;
        event.preventDefault();
        dropzone.classList.remove("is-drag-over");
        input.files = event.dataTransfer.files;
        input.dispatchEvent(new Event("change"));
    });
});

document.addEventListener("dragstart", (event) => {
    const card = event.target.closest("[data-file-card]");
    if (!card) return;
    if (event.target.closest(".card-menu")) return;

    const fileName = card.querySelector(".file-info h3")?.textContent?.trim() || "File";
    dragPreview?.remove();
    dragPreview = document.createElement("div");
    dragPreview.className = "drag-preview";
    dragPreview.textContent = fileName;
    document.body.append(dragPreview);

    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", card.dataset.fileId);
    event.dataTransfer.setDragImage(dragPreview, 18, 18);
    card.classList.add("is-dragging");
});

document.addEventListener("dragend", (event) => {
    event.target.closest("[data-file-card]")?.classList.remove("is-dragging");
    dragPreview?.remove();
    dragPreview = null;
    document.querySelectorAll(".is-drag-over").forEach((target) => {
        target.classList.remove("is-drag-over");
    });
});

document.addEventListener("dragover", (event) => {
    const target = event.target.closest("[data-drop-target]");
    if (!target || !event.dataTransfer.types.includes("text/plain")) return;

    event.preventDefault();
    target.classList.add("is-drag-over");
});

document.addEventListener("dragleave", (event) => {
    const target = event.target.closest("[data-drop-target]");
    if (!target || target.contains(event.relatedTarget)) return;

    target.classList.remove("is-drag-over");
});

document.addEventListener("drop", async (event) => {
    const target = event.target.closest("[data-drop-target]");
    if (!target) return;

    const fileId = event.dataTransfer.getData("text/plain");
    if (!fileId) return;

    event.preventDefault();
    target.classList.remove("is-drag-over");

    try {
        await moveFile(fileId, target.dataset.folderId, target);
    } catch (error) {
        showToast(error.message, true);
    }
});

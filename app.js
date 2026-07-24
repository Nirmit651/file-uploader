import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import session from "express-session";
import passport from "passport";
import appRouter from "./routes/router.js";
import "./config/passport.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = process.env.PORT || 3001;

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || "dev-secret",
  resave: false,
  saveUninitialized: false,
}));
app.use(passport.initialize());
app.use(passport.session());

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");

app.use((req, res, next) => {
  res.locals.currentUser = req.user;
  res.locals.formatBytes = (bytes = 0) => {
    const units = ["B", "KB", "MB", "GB"];
    let size = Number(bytes) || 0;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex += 1;
    }

    return `${size >= 10 || unitIndex === 0 ? Math.round(size) : size.toFixed(1)} ${units[unitIndex]}`;
  };
  res.locals.formatDate = (date) => new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(date));
  res.locals.fileExtension = (fileName = "") => {
    const extension = path.extname(fileName).replace(".", "").toUpperCase();
    return extension || "FILE";
  };
  res.locals.fileKind = (file) => {
    if (file.mimeType?.startsWith("image/")) return "image";
    if (file.mimeType === "application/pdf") return "pdf";
    if (file.mimeType?.startsWith("audio/")) return "audio";
    if (file.mimeType?.startsWith("video/")) return "video";
    if (file.mimeType?.includes("spreadsheet") || file.mimeType?.includes("excel") || /\.(csv|xls|xlsx)$/i.test(file.originalName)) return "sheet";
    if (file.mimeType?.includes("word") || file.mimeType?.includes("text") || /\.(txt|md|doc|docx)$/i.test(file.originalName)) return "doc";
    if (/\.(zip|rar|7z|tar|gz)$/i.test(file.originalName)) return "archive";
    return "generic";
  };
  res.locals.noticeText = {
    uploaded: "Upload complete.",
    moved: "File moved.",
    fileDeleted: "File deleted.",
    folderCreated: "Folder created.",
    folderRenamed: "Folder renamed.",
    folderDeleted: "Folder deleted. Files inside it were moved back to My Files.",
  };
  next();
});

app.use(express.static(path.join(__dirname, "public")));

app.use("/", appRouter);

app.listen(PORT, () => {
  console.log(`Server is listening at http://localhost:${PORT}`);
});

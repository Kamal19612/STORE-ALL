import fs from "node:fs";
import path from "node:path";

const APK_MIME = "application/vnd.android.package-archive";

/**
 * Sert les .apk avec le bon Content-Type (sinon Chrome Android enregistre en .zip).
 */
export function apkMimePlugin() {
  return {
    name: "apk-mime",
    configureServer(server) {
      serveApkWithMime(server);
    },
    configurePreviewServer(server) {
      serveApkWithMime(server);
    },
  };
}

function serveApkWithMime(server) {
  const publicRoot = path.resolve(
    server.config.root,
    server.config.publicDir ?? "public",
  );

  server.middlewares.use((req, res, next) => {
    const urlPath = (req.url ?? "").split("?")[0];
    if (!urlPath.toLowerCase().endsWith(".apk")) return next();

    const relative = decodeURIComponent(urlPath.replace(/^\//, ""));
    const filePath = path.join(publicRoot, relative);
    if (!filePath.startsWith(publicRoot) || !fs.existsSync(filePath)) {
      return next();
    }

    const name = path.basename(filePath);
    const stat = fs.statSync(filePath);
    res.statusCode = 200;
    res.setHeader("Content-Type", APK_MIME);
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.setHeader("Content-Length", stat.size);
    res.setHeader("Cache-Control", "public, max-age=3600");
    fs.createReadStream(filePath).pipe(res);
  });
}

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const checkBuilt = process.argv.includes("--built");

const REQUIRED_FILES = [
  ".env.example",
  ".gitignore",
  ".dockerignore",
  ".npmrc",
  "Dockerfile",
  "README.md",
  "bun.lock",
  "eslint.config.mjs",
  "firebase-applet-config.json",
  "firebase-blueprint.json",
  "firestore.rules",
  "index.html",
  "metadata.json",
  "package.json",
  "package-lock.json",
  "server.ts",
  "server/config/constants.ts",
  "server/middleware/errorHandler.ts",
  "server/routes/cgpRoutes.ts",
  "server/services/gemini.ts",
  "server/services/provenance.ts",
  "tsconfig.json",
  "vite.config.ts",
  ".github/workflows/ci.yml",
  "colab/H_gph_CGP_Studio_Colab_Deploy.ipynb",
  "scripts/colab-bootstrap.sh",
  "scripts/colab_launcher.py",
  "scripts/verify-repo.mjs",
  "src/App.tsx",
  "src/main.tsx",
  "src/index.css",
  "src/i18n/translations.ts",
  "src/lib/cgpEngine.ts",
  "src/lib/cloudVault.ts",
  "src/lib/e2ee.ts",
  "src/lib/firebase.ts",
  "src/components/CitationLogSidebar.tsx",
  "src/components/ErrorBoundary.tsx",
  "src/components/SearchMatchView.tsx",
  "src/components/SecurityView.tsx",
  "src/components/SpectralView.tsx",
  "src/components/TrajectoryChart.tsx",
  "src/components/VaultView.tsx",
  "src/components/WorkbenchView.tsx",
];

function sha256File(absPath) {
  const buf = fs.readFileSync(absPath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

const missing = [];
const checksums = {};

for (const relPath of REQUIRED_FILES) {
  const absPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(absPath)) {
    missing.push(relPath);
  } else {
    checksums[relPath] = sha256File(absPath);
  }
}

if (missing.length > 0) {
  console.error("Repository verification failed. Missing files:");
  for (const item of missing) {
    console.error(`  - ${item}`);
  }
  process.exit(1);
}

const pkg = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8")
);
for (const scriptName of ["dev", "build", "start", "lint", "verify"]) {
  if (!pkg.scripts?.[scriptName]) {
    console.error(`Missing required npm script in package.json: ${scriptName}`);
    process.exit(1);
  }
}

const meta = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, "metadata.json"), "utf8")
);
if (
  !Array.isArray(meta.majorCapabilities) ||
  !meta.majorCapabilities.includes("MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API")
) {
  console.error(
    "metadata.json must declare MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API."
  );
  process.exit(1);
}

if (checkBuilt) {
  const distHtml = path.join(ROOT_DIR, "dist", "index.html");
  if (!fs.existsSync(distHtml)) {
    console.error("dist/index.html missing. Run `npm run build` first.");
    process.exit(1);
  }
}

const manifestInput = REQUIRED_FILES.sort()
  .map((file) => `${file}:${checksums[file]}`)
  .join("\n");
const repoDigest = crypto
  .createHash("sha256")
  .update(manifestInput, "utf8")
  .digest("hex");

console.log(
  JSON.stringify(
    {
      status: "verified",
      filesChecked: REQUIRED_FILES.length,
      builtArtifactChecked: checkBuilt,
      nodeVersion: process.version,
      deterministicRepoSha256: repoDigest,
    },
    null,
    2
  )
);

import { mkdir, copyFile } from "node:fs/promises";

const outputDirectory = "dist";
const appFiles = [
  "index.html",
  "manifest.webmanifest",
  "service-worker.js",
  "icon.png",
  "icon-192.png",
  "icon-512.png"
];

await mkdir(outputDirectory, { recursive: true });
await Promise.all(appFiles.map((file) => copyFile(file, `${outputDirectory}/${file}`)));

import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const release = join(root, "release");
const output = join(release, "codex");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function writeJson(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
}

mkdirSync(release, { recursive: true });
const staging = mkdtempSync(join(release, ".codex-"));
try {
  const plugin = join(staging, "plugins", "mysql-mate");
  const server = join(plugin, "server");
  const marketplace = join(staging, ".agents", "plugins");
  mkdirSync(server, { recursive: true });
  mkdirSync(marketplace, { recursive: true });

  for (const file of ["package.json", "package-lock.json"]) {
    copyFileSync(join(root, file), join(server, file));
  }
  cpSync(join(root, "build"), join(server, "build"), { recursive: true });
  copyFileSync(join(root, "LICENSE"), join(plugin, "LICENSE"));
  execFileSync(process.execPath, [process.env.npm_execpath, "ci", "--omit=dev", "--prefer-offline"], {
    cwd: server,
    stdio: "inherit",
  });

  writeJson(join(plugin, "plugin.json"), {
    $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
    name: "mysql-mate",
    version,
    description: "Inspect MySQL schemas and run read-only SQL from Codex.",
    extensions: { "com.openai": { interface: { displayName: "MySQL Mate" } } },
  });
  writeJson(join(plugin, "mcp.json"), {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: {
      "mysql-mate": {
        type: "stdio",
        command: "node",
        args: ["${PLUGIN_ROOT}/server/build/index.js"],
        cwd: "${PLUGIN_ROOT}",
        env: { READ_ONLY: "true" },
        env_vars: ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME", "DB_POOL_LIMIT"],
      },
    },
  });
  writeJson(join(marketplace, "marketplace.json"), {
    name: "mysql-mate",
    interface: { displayName: "MySQL Mate" },
    plugins: [{
      name: "mysql-mate",
      source: { source: "local", path: "./plugins/mysql-mate" },
      policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
      category: "Developer Tools",
    }],
  });

  rmSync(output, { recursive: true, force: true });
  renameSync(staging, output);
  console.log("Built the Codex marketplace in release/codex");
} finally {
  rmSync(staging, { recursive: true, force: true });
}

import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const repositoryPath = process.env.REA_REPOSITORY || path.join(projectRoot, ".tools", "rea");
const workbench = projectRoot;
const require = createRequire(path.join(repositoryPath, "package.json"));
const { Client } = require("@modelcontextprotocol/client");
const { StdioClientTransport } = require("@modelcontextprotocol/client/stdio");
const outputDirectory = path.resolve(
  process.argv[3] || path.join(projectRoot, "research", "runs", String(Date.now())),
);
await fs.mkdir(outputDirectory, { recursive: true });
const environment = {
  PATH: process.env.PATH ?? "/usr/bin:/bin",
  HOME: process.env.HOME ?? "/home/agent",
  REA_JADX_MCP_JAR:
    process.env.REA_JADX_MCP_JAR ||
    path.join(projectRoot, ".tools", "android", "jadx-headless-mcp-0.8.0-all.jar"),
  REA_LOG_LEVEL: "warn",
};
if (process.env.JAVA_HOME) environment.JAVA_HOME = process.env.JAVA_HOME;
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [`${repositoryPath}/scripts/rea.mjs`, "mcp"],
  cwd: workbench,
  env: environment,
  stderr: "pipe",
});
let diagnostics = "";
transport.stderr?.on("data", (chunk) => {
  diagnostics += chunk.toString();
});
const client = new Client({ name: "gym-apk-investigation", version: "1.0.0" });
let connected = false;
let hasEvidence = false;
let resetDone = false;
let toolDefinitions = [];
try {
  await client.connect(transport);
  connected = true;
  const catalog = await client.listTools();
  toolDefinitions = catalog.tools;
  await fs.writeFile(`${outputDirectory}/tool-catalog.json`, JSON.stringify(catalog, null, 2));
  const server = client.getServerVersion();
  await fs.writeFile(
    `${outputDirectory}/connection.json`,
    JSON.stringify(
      {
        server,
        toolCount: catalog.tools.length,
        sourceCommit: "21cfc809bc9465b4c39d0f14874bdbbd58159f44",
        connectedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
  const names = [
    "inspect_android_package",
    "search_android_classes",
    "inspect_android_class",
    "inspect_android_method",
    "trace_android_references",
    "export_evidence_bundle",
    "reset_investigation",
    "get_evidence_bundle",
  ];
  if (!process.argv[2] || process.argv[2] === "discover") {
    console.log(
      JSON.stringify(
        {
          server,
          toolCount: catalog.tools.length,
          selectedTools: catalog.tools
            .filter((t) => names.includes(t.name))
            .map((t) => ({ name: t.name, inputSchema: t.inputSchema })),
        },
        null,
        2,
      ),
    );
  } else {
    const requests = JSON.parse(await fs.readFile(path.resolve(process.argv[2]), "utf8"));
    for (const [index, request] of requests.entries()) {
      if (typeof request.arguments?.path === "string")
        request.arguments.path = path.resolve(projectRoot, request.arguments.path);
      const definition = catalog.tools.find((t) => t.name === request.name);
      if (!definition) throw new Error(`Tool is not advertised: ${request.name}`);
      const started = Date.now();
      const result = await client.callTool(request, {
        toolDefinition: definition,
        timeout: 180000,
      });
      const file = `${outputDirectory}/${String(index + 1).padStart(2, "0")}-${request.name}.json`;
      await fs.writeFile(
        file,
        JSON.stringify({ request, elapsedMs: Date.now() - started, result }, null, 2),
      );
      console.log(
        JSON.stringify({
          tool: request.name,
          file,
          isError: result.isError ?? false,
          elapsedMs: Date.now() - started,
          structuredKeys:
            result.structuredContent && typeof result.structuredContent === "object"
              ? Object.keys(result.structuredContent)
              : [],
        }),
      );
      if (result.isError) throw new Error(`Tool returned an error; inspect ${file}`);
      if (request.name === "reset_investigation") resetDone = true;
      else if (request.name !== "get_evidence_bundle") hasEvidence = true;
    }
  }
} finally {
  try {
    if (connected && hasEvidence && !resetDone) {
      const definition = toolDefinitions.find((t) => t.name === "reset_investigation");
      if (definition) {
        const savePath = `${outputDirectory}/investigation-evidence-${Date.now()}.json`;
        const result = await client.callTool(
          { name: "reset_investigation", arguments: { save_path: savePath, overwrite: false } },
          { toolDefinition: definition, timeout: 180000 },
        );
        await fs.writeFile(
          `${outputDirectory}/checkpoint-result.json`,
          JSON.stringify({ savePath, result }, null, 2),
        );
        if (result.isError)
          console.error("Evidence checkpoint reported an error; see checkpoint-result.json");
        else console.log(JSON.stringify({ checkpoint: savePath }));
      }
    }
  } finally {
    try {
      await client.close();
    } finally {
      await transport.close();
    }
    await fs.writeFile(`${outputDirectory}/server-stderr.log`, diagnostics);
  }
}

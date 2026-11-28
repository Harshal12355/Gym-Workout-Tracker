"""Prepare the pinned REA source and Android engine for this project."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tomllib
import urllib.request

PROJECT = Path(__file__).resolve().parents[1]
REVISION = "21cfc809bc9465b4c39d0f14874bdbbd58159f44"
JAR_NAME = "jadx-headless-mcp-0.8.0-all.jar"
JAR_SHA256 = "4b9a01c23845c123c217840182d2b5f2c26a7ca20dec3d08810b310fc80a2372"
JAR_URL = f"https://github.com/1013503897/jadx-headless-mcp/releases/download/v0.8.0/{JAR_NAME}"


def run(args, cwd=None):
    subprocess.run(args, cwd=cwd, check=True)


def check(repo, jar):
    revision = subprocess.check_output(
        ["git", "-C", str(repo), "rev-parse", "HEAD"], text=True
    ).strip()
    if revision != REVISION:
        raise ValueError(f"REA revision differs from the pin: {revision}")
    if not (repo / "dist/mcp/main.js").is_file():
        raise ValueError("REA has not been built")
    digest = hashlib.sha256(jar.read_bytes()).hexdigest()
    if digest != JAR_SHA256:
        raise ValueError("Android engine SHA-256 differs from the REA pin")
    modules = subprocess.check_output(["java", "--list-modules"], text=True)
    if not any(line.startswith("jdk.compiler@") for line in modules.splitlines()):
        raise ValueError("Select a full JDK with the compiler module")
    print(json.dumps({"source_revision": revision, "jar_sha256": digest, "built": True}))


def configure(repo, jar):
    dest = PROJECT / ".codex/config.toml"
    existing = dest.read_text() if dest.exists() else ""
    config = tomllib.loads(existing)
    expected = {
        "command": shutil.which("node"),
        "args": [str(repo / "scripts/rea.mjs"), "mcp"],
        "env": {"REA_JADX_MCP_JAR": str(jar)},
    }
    if os.environ.get("JAVA_HOME"):
        expected["env"]["JAVA_HOME"] = os.environ["JAVA_HOME"]
    selected = config.get("mcp_servers", {}).get("rea")
    if selected is not None:
        if selected != expected:
            raise ValueError("Existing project REA configuration differs; preserve it and review manually")
        print("Project REA configuration already matches")
        return
    if dest.exists():
        backup = dest.with_suffix(".toml.bak")
        if backup.exists():
            raise ValueError("An existing Codex configuration backup needs review before another edit")
        shutil.copyfile(dest, backup)
    quote = json.dumps
    block = (
        "\n[mcp_servers.rea]\n"
        f"command = {quote(expected['command'])}\n"
        f"args = {quote(expected['args'])}\n"
        "\n[mcp_servers.rea.env]\n"
        f"REA_JADX_MCP_JAR = {quote(str(jar))}\n"
        + (f"JAVA_HOME = {quote(expected['env']['JAVA_HOME'])}\n" if "JAVA_HOME" in expected["env"] else "")
    )
    tomllib.loads(existing + block)
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(existing + block)
    print("Wrote project-scoped Codex MCP configuration")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify existing files without installing")
    parser.add_argument("--configure-codex", action="store_true")
    parser.add_argument("--repo-path", type=Path, default=PROJECT / ".tools/rea")
    parser.add_argument("--jar-path", type=Path, default=PROJECT / ".tools/android" / JAR_NAME)
    args = parser.parse_args()
    repo, jar = args.repo_path.resolve(), args.jar_path.resolve()
    for command in ["git", "node", "npx", "java"]:
        if shutil.which(command) is None:
            raise SystemExit(f"Required existing prerequisite is missing: {command}")
    if not args.check:
        if not repo.exists():
            repo.parent.mkdir(parents=True, exist_ok=True)
            run(["git", "clone", "--filter=blob:none", "https://github.com/morluto/rea.git", str(repo)])
            run(["git", "-C", str(repo), "checkout", "--detach", REVISION])
        revision = subprocess.check_output(["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()
        if revision != REVISION:
            raise SystemExit("Existing checkout differs from the pin; it was left unchanged")
        run(["npx", "--yes", "npm@11.21.3", "ci", "--no-audit", "--no-fund"], repo)
        run(["npx", "--yes", "npm@11.21.3", "run", "build:cached"], repo)
        if not jar.exists():
            jar.parent.mkdir(parents=True, exist_ok=True)
            temp = jar.with_suffix(".download")
            urllib.request.urlretrieve(JAR_URL, temp)
            if hashlib.sha256(temp.read_bytes()).hexdigest() != JAR_SHA256:
                temp.unlink()
                raise SystemExit("Downloaded Android engine failed hash verification")
            temp.replace(jar)
    check(repo, jar)
    if args.configure_codex:
        configure(repo, jar)


if __name__ == "__main__":
    main()

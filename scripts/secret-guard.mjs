#!/usr/bin/env node
/**
 * PreToolUse guard for Kiro's guard-secret-writes hook.
 *
 * Kiro passes the tool event as JSON on stdin. The exact envelope differs
 * between surfaces, so this script does not depend on a fixed shape: it scans
 * the whole event for a path that points at a .env file and blocks the write
 * unless the file is the documented .env.example template.
 *
 * Exit code 2 blocks the triggering tool call (Kiro hook contract).
 */
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk;
});
process.stdin.on("end", () => {
  const matches = input.match(/\.env(?!\.example)[A-Za-z0-9._-]*/g) ?? [];
  if (matches.length > 0) {
    process.stderr.write(
      `Blocked a write to a secret file (${matches[0]}). ` +
        "Document variable names in .env.example instead.\n",
    );
    process.exit(2);
  }
  process.exit(0);
});

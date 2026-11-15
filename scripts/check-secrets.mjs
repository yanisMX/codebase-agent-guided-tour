// T5 secret grep, run by `npm run check` and CI.
// Patterns are assembled from parts so this file does not match itself.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const patterns = [["sk", "ant", ""].join("-"), ["gh", "p_"].join(""), ["github", "pat", ""].join("_")];
const excluded = [":!scripts/check-secrets.mjs", ":!docs", ":!.claude", ":!package-lock.json", ":!skills-lock.json"];

function grep(args, command = "git") {
  try {
    return execFileSync(command, args, { encoding: "utf8" }).trim();
  } catch (error) {
    if (error.status === 1) return ""; // no match
    throw error;
  }
}

let failed = false;

const tracked = grep(["grep", "-I", "-n", "-E", patterns.join("|"), "--", ".", ...excluded]);
if (tracked) {
  console.error("Possible secret in tracked files:\n" + tracked);
  failed = true;
}

const publicEnv = grep(["grep", "-I", "-n", "-E", "NEXT_PUBLIC_[A-Z_]*(KEY|TOKEN|SECRET|SALT)", "--", "src", ".env.example", "next.config.ts"]);
if (publicEnv) {
  console.error("Secret-looking NEXT_PUBLIC_ variable:\n" + publicEnv);
  failed = true;
}

const history = grep(["log", "--all", "--oneline", "-G", patterns.join("|"), "--", ".", ...excluded]);
if (history) {
  console.error("Secret pattern found in git history:\n" + history);
  failed = true;
}

// What ships to the browser: after `npm run build`, nothing in .next/static may hold a secret pattern.
if (existsSync(".next/static")) {
  const built = grep(["-r", "-I", "-l", "-E", patterns.join("|"), ".next/static"], "grep");
  if (built) {
    console.error("Possible secret in the browser bundle (.next/static):\n" + built);
    failed = true;
  }
}

if (failed) process.exit(1);
console.log(`secret grep: clean (tracked files, history of all branches${existsSync(".next/static") ? ", .next/static" : ""})`);

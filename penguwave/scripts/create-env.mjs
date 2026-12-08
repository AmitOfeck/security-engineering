// Creates backend/.env for a local run, so nobody has to edit it by hand
// (D-152). It fills a random JWT secret and random demo-user passwords,
// turns on TRUST_PROXY=loopback for the Vite proxy, and prints the
// passwords once. It never overwrites an existing .env: the database keeps
// the users created with the old passwords.
import { randomBytes, randomInt } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Demo users and the variable that holds each one's password. */
export const DEMO_USERS = [
  ["admin@penguwave.io", "SEED_ADMIN_PASSWORD"],
  ["analyst@penguwave.io", "SEED_ANALYST_PASSWORD"],
  ["viewer@penguwave.io", "SEED_VIEWER_PASSWORD"],
  ["disabled@penguwave.io", "SEED_DISABLED_PASSWORD"],
];

// No look-alikes (0/O, 1/l/I), so a password can be typed from the screen.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 4 groups of 4 random characters: 19 characters, about 92 bits. */
export function demoPassword() {
  const groups = [];
  for (let g = 0; g < 4; g++) {
    let group = "";
    for (let i = 0; i < 4; i++) group += ALPHABET[randomInt(ALPHABET.length)];
    groups.push(group);
  }
  return groups.join("-");
}

/** The template with the generated values filled in. */
export function fillTemplate(template, values) {
  let text = template.replace(
    /^# ?TRUST_PROXY=loopback$/m,
    "TRUST_PROXY=loopback",
  );
  for (const [name, value] of Object.entries(values)) {
    text = text.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`);
  }
  return text;
}

/**
 * Writes `target` from `example`. Returns the demo passwords, or null when
 * `target` already exists (it is left untouched).
 */
export function createEnv(example, target) {
  const passwords = Object.fromEntries(
    DEMO_USERS.map(([, name]) => [name, demoPassword()]),
  );
  const text = fillTemplate(readFileSync(example, "utf8"), {
    JWT_SECRET: randomBytes(32).toString("base64"),
    ...passwords,
  });
  try {
    // 'wx' fails if the file exists; 0o600 keeps it readable by its owner only.
    writeFileSync(target, text, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code === "EEXIST") return null;
    throw error;
  }
  return passwords;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const backend = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "backend",
  );
  const target = join(backend, ".env");
  const passwords = createEnv(join(backend, ".env.example"), target);
  if (!passwords) {
    console.log("backend/.env already exists: left as it is.");
    console.log(
      "The demo passwords are the SEED_*_PASSWORD lines in backend/.env.",
    );
  } else {
    console.log(
      "\nCreated backend/.env with a random JWT secret and demo passwords.\n",
    );
    console.log("  Demo users (also saved in backend/.env):");
    for (const [email, name] of DEMO_USERS) {
      const note = email.startsWith("disabled")
        ? "  (disabled: cannot sign in)"
        : "";
      console.log(`    ${email.padEnd(24)}${passwords[name]}${note}`);
    }
    console.log("\n  Next: npm run dev, then open http://localhost:5173\n");
  }
}

import { isPasswordHash, verifyPassword } from "../src/auth";
import { readHidden, readPiped } from "./read-password";

const hash = process.env.AUTH_PASSWORD_HASH;
if (hash === undefined || !isPasswordHash(hash)) {
  console.error("AUTH_PASSWORD_HASH is missing or invalid.");
  process.exit(1);
}

const password = process.stdin.isTTY ? await readHidden("Password: ") : await readPiped();
if (!(await verifyPassword(password, hash))) {
  console.error("Password does not match.");
  process.exit(1);
}

console.log("Password matches.");

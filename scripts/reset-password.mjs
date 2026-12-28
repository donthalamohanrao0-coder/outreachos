// Sets a new random password for the app's only login and saves it to .new-password.
// Run: node scripts/reset-password.mjs
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

process.loadEnvFile(new URL("../.env.local", import.meta.url));
const { auth } = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const list = await auth.admin.listUsers();
if (list.error) throw list.error;
const { users } = list.data;
if (users.length !== 1) throw new Error(`Expected one user, found ${users.length}. Reset it in the Supabase dashboard.`);

const password = randomBytes(15).toString("base64url");
// Saved first, so a changed password can never be lost.
writeFileSync(new URL("../.new-password", import.meta.url), password + "\n", { mode: 0o600, flag: "wx" });
const { error } = await auth.admin.updateUserById(users[0].id, { password });
if (error) throw error;
console.log("Password changed. It is in .new-password");

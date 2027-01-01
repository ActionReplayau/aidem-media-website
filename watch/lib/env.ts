// Settings come from Cloudflare Pages > Settings > Variables and secrets.
// Nothing secret is stored in this repository.
export interface Env {
  DB: D1Database;
  // The admin password. It also signs the "password accepted" cookies given to viewers,
  // so changing it signs everyone out (admin and viewers of password-protected pages).
  ADMIN_PASSWORD: string;
}

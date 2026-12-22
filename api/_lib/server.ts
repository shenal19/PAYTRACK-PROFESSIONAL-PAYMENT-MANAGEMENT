import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
export interface VercelRequest extends AsyncIterable<Uint8Array | string> {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: any;
}
export interface VercelResponse {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponse;
  json(value: unknown): VercelResponse;
  end(): VercelResponse;
}

function adminApp() {
  if (getApps().length) return getApps()[0]!;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured");
  const serviceAccount = JSON.parse(raw);
  return initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.project_id });
}

export async function requireUser(req: VercelRequest) {
  const header = String(req.headers.authorization || "");
  if (!header.startsWith("Bearer ")) throw Object.assign(new Error("Missing bearer token"), { status: 401 });
  const token = header.slice(7);
  // Initialize Admin outside the token-verification catch so missing server
  // credentials are reported as configuration errors (500), not false 401s.
  const app = adminApp();
  try { return await getAuth(app).verifyIdToken(token); }
  catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String((error as {code:unknown}).code) : "unknown";
    console.error("Firebase ID token verification failed:", code);
    const message = code === "auth/id-token-expired" ? "Your Firebase session expired. Sign out and sign in again." : code === "auth/argument-error" || code === "auth/invalid-id-token" ? "Firebase rejected the ID token. Check that the client and Admin SDK use the same Firebase project." : "Firebase could not verify your sign-in session. Please sign in again.";
    throw Object.assign(new Error(message), { status: 401 });
  }
}

export function firestore() { adminApp(); return getFirestore(); }

export function methodNotAllowed(res: VercelResponse, allowed: string) {
  res.setHeader("Allow", allowed);
  return res.status(405).json({ error: "Method not allowed" });
}

export function handleError(res: VercelResponse, error: unknown) {
  const status = typeof error === "object" && error && "status" in error ? Number((error as {status:number}).status) : 500;
  const message = error instanceof Error ? error.message : "Unexpected server error";
  return res.status(status >= 400 && status < 600 ? status : 500).json({ error: status === 500 ? "Server configuration or processing error" : message });
}

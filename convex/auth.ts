import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupGoogle } from "@convex-dev/auth/methods/google/server";
import { components, internal } from "./_generated/api";

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

// Where Google may send people back to after signing in
const APP_ORIGINS = ["https://upsaathi-webapp.vercel.app", "http://localhost:3000"];

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(auth, {
  component: components.authGoogle,
  allowedRedirectOrigins: APP_ORIGINS,
}).attachUserCallbacks({ createUser: internal.users.createUserGoogle, onSignIn: internal.users.onSignInGoogle });

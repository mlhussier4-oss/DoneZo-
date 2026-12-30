import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { REMEMBER_COOKIE, sessionOnly } from "./remember";

const ACTIVITY_COOKIE = "hh_active";

/**
 * Refreshes the login session cookie on each request and returns whether
 * a user is signed in. This is only a convenience redirect: every page,
 * action and database query checks permissions again on its own.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          const remember = request.cookies.get(REMEMBER_COOKIE)?.value;
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, sessionOnly(options, remember)));
        },
      },
    },
  );

  // Do not add code between client creation and this call (Supabase SSR guidance).
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (userId) await noteDailyActivity(request, response, supabase, userId);
  return { response, isSignedIn: Boolean(userId) };
}

/** The day in Austin, as yyyy-mm-dd. */
function austinDay(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/**
 * Admin dashboard "who used HomeHire today" (owner request 2026-12-30): record that this signed-in person
 * used the site today. A cookie keeps it to one database call per person, per browser, per day.
 * Failure never blocks the page.
 */
async function noteDailyActivity(request: NextRequest, response: NextResponse, supabase: { rpc: (fn: "note_activity") => PromiseLike<{ error: unknown }> }, userId: string) {
  const stamp = `${austinDay()}.${userId}`;
  if (request.cookies.get(ACTIVITY_COOKIE)?.value === stamp) return;
  try {
    const { error } = await supabase.rpc("note_activity");
    if (error) return;
    response.cookies.set(ACTIVITY_COOKIE, stamp, { maxAge: 60 * 60 * 26, path: "/", sameSite: "lax", httpOnly: true, secure: request.nextUrl.protocol === "https:" });
  } catch {
    // Ignore: counting is a nice-to-have, the page matters more.
  }
}

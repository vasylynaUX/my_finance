import { createServerClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { NextResponse, type NextRequest } from "next/server";

// Оновлює сесію Supabase і не пускає на сторінки без входу.
export async function proxy(request: NextRequest) {
  try {
    return await guard(request);
  } catch (e) {
    console.error("proxy failed", e);
    const msg = e instanceof Error ? e.message : String(e);
    return new NextResponse(`Помилка підключення до Supabase: ${msg.slice(0, 200)}\nАдреса, яку отримав сайт: ${JSON.stringify(SUPABASE_URL)}`, {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}

async function guard(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_DEMO === "1") return NextResponse.next({ request });
  // Сторінка вішліста за посиланням відкривається гостям без входу.
  if (request.nextUrl.pathname.startsWith("/w/")) return NextResponse.next({ request });
  // Запрошення й відновлення пароля теж відкриваються без входу (і тоді, коли в браузері вже хтось увійшов).
  if (/^\/(invite\/|privacy$|forgot$|reset$|api\/access\/accept$)/.test(request.nextUrl.pathname)) return NextResponse.next({ request });
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return new NextResponse(
      "Не налаштовано підключення до Supabase: додайте NEXT_PUBLIC_SUPABASE_URL і NEXT_PUBLIC_SUPABASE_ANON_KEY у Vercel → Settings → Environment Variables і зробіть Redeploy.",
      { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims;
  const isLogin = request.nextUrl.pathname.startsWith("/login");

  if (!signedIn && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // Сайт, яким поділилися, не губиться: після входу відкриється його додавання.
    // (Адресу після # браузер переносить на сторінку входу сам.)
    url.search = request.nextUrl.pathname === "/finds" ? `?next=${encodeURIComponent("/finds" + request.nextUrl.search)}` : "";
    return NextResponse.redirect(url);
  }
  if (signedIn && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/finance/plan";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|ico)$).*)"],
};

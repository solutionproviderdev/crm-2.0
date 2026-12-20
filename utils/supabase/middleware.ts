import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isRouteAllowed, PUBLIC_DASHBOARD_ROUTES, PERMISSION_ROUTE_MAP } from "@/lib/permissions";
import type { PermissionMap, PermissionRoute } from "@/lib/permissions";
import { PROTECTED_PREFIXES } from "@/lib/site/config";

function matchesPermissionRoute(pathname: string, route: PermissionRoute): boolean {
  const normalized = route.path.endsWith("/") ? route.path.slice(0, -1) : route.path;
  if (route.exact) return pathname === normalized;
  return pathname === normalized || pathname.startsWith(`${normalized}/`);
}

const PUBLIC_PAGE_SLUGS: Record<string, string> = {
  "/": "home",
  "/about": "about",
  "/contact": "contact",
  "/terms": "terms",
  "/privacy": "privacy",
};

/** RFC 8288 Link header advertising the agent-readable resources of the site. */
const AGENT_LINK_HEADER = [
  '</llms.txt>; rel="describedby"; type="text/plain"',
  '</sitemap.xml>; rel="sitemap"; type="application/xml"',
  '</md/home>; rel="alternate"; type="text/markdown"',
  '</.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"',
].join(", ");

function wantsMarkdown(request: NextRequest): boolean {
  return (request.headers.get("accept") ?? "").includes("text/markdown");
}

function withAgentHeaders(response: NextResponse, withLink: boolean): NextResponse {
  response.headers.set("Vary", "Accept");
  if (withLink) response.headers.set("Link", AGENT_LINK_HEADER);
  return response;
}

export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const firstSegment = path.split("/")[1] ?? "";

  // ── Public pages (no auth, no Supabase round-trip). "/" is handled below
  // because signed-in staff are sent on to the dashboard. ──
  if (path !== "/" && path in PUBLIC_PAGE_SLUGS) {
    if (wantsMarkdown(request)) {
      const url = request.nextUrl.clone();
      url.pathname = `/md/${PUBLIC_PAGE_SLUGS[path]}`;
      return withAgentHeaders(NextResponse.rewrite(url), false);
    }
    return withAgentHeaders(NextResponse.next(), false);
  }

  // Machine-readable files, the MCP endpoint and Markdown views are public.
  if (
    path === "/robots.txt" ||
    path === "/sitemap.xml" ||
    path === "/llms.txt" ||
    path === "/mcp" ||
    path.startsWith("/.well-known/") ||
    path.startsWith("/md/")
  ) {
    return NextResponse.next();
  }

  // Homepage visitors without a Supabase session cookie (agents, customers)
  // get the public landing page without touching Supabase.
  if (path === "/" && !request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    if (wantsMarkdown(request)) {
      const url = request.nextUrl.clone();
      url.pathname = "/md/home";
      return withAgentHeaders(NextResponse.rewrite(url), true);
    }
    return withAgentHeaders(NextResponse.next(), true);
  }

  // Unknown URL (not a protected area): let Next.js answer with a real 404
  // instead of redirecting to /login, which would end in HTTP 200.
  if (path !== "/" && path !== "/login" && !PROTECTED_PREFIXES.some((p) => p === firstSegment)) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY || '';

  const supabase = createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // refreshing the auth token
  const { data: { user } } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // Homepage: signed-in staff go to the dashboard; everyone else (agents,
  // customers) sees the public landing page.
  if (pathname === "/") {
    if (user) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      const redirectResponse = NextResponse.redirect(url);
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie.name, cookie.value);
      });
      return redirectResponse;
    }
    if (wantsMarkdown(request)) {
      const url = request.nextUrl.clone();
      url.pathname = "/md/home";
      return withAgentHeaders(NextResponse.rewrite(url), true);
    }
    return withAgentHeaders(NextResponse.next(), true);
  }

  // By default, protect all routes in this CRM EXCEPT /login
  const isPublicRoute = pathname === '/login';

  if (!isPublicRoute) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      const redirectResponse = NextResponse.redirect(url);
      
      // Copy cookies from refreshed supabaseResponse to the redirect response
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie.name, cookie.value);
      });

      return redirectResponse;
    }
  }

  // Redirect authenticated users away from /login
  if (pathname === '/login' && user) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    const redirectResponse = NextResponse.redirect(url);

    // Copy cookies from refreshed supabaseResponse to the redirect response
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value);
    });

    return redirectResponse;
  }

  // --- Permission Enforcement for Authenticated Users ---
  if (user && !isPublicRoute) {
    // 1. Skip check for internals/static files
    if (
      pathname.startsWith('/_next') || 
      pathname.startsWith('/api') || 
      pathname === '/favicon.ico' || 
      pathname.startsWith('/public') ||
      pathname.startsWith('/site.webmanifest')
    ) {
      return supabaseResponse;
    }

    // 2. Check if this path matches a PUBLIC_DASHBOARD_ROUTES prefix — bypass entirely
    if (PUBLIC_DASHBOARD_ROUTES.some((route) => matchesPermissionRoute(pathname, route))) {
      return supabaseResponse;
    }

    // 3. Only enforce permissions for routes that are ACTUALLY GATED in PERMISSION_ROUTE_MAP.
    //    Any route not listed there is auth-only (allowed for any logged-in user).
    const allGatedRoutes = Object.values(PERMISSION_ROUTE_MAP).flat();
    const isGatedRoute = allGatedRoutes.some(
      (route) => matchesPermissionRoute(pathname, route)
    );

    // Route is not gated at all — let it through (it's auth-only)
    if (!isGatedRoute) {
      return supabaseResponse;
    }

    // 4. This IS a gated route → fetch user's role permissions and check
    const { data: userRow } = await supabase
      .from('users')
      .select('type, role_id')
      .eq('id', user.id)
      .single();

    let permissions: PermissionMap = {};
    const isAdmin = userRow?.type === 'Admin';

    if (!isAdmin && userRow?.role_id) {
      const { data: roleRow } = await supabase
        .from('roles')
        .select('permissions')
        .eq('id', userRow.role_id)
        .single();
      
      if (roleRow && roleRow.permissions) {
        permissions = roleRow.permissions as PermissionMap;
      }
    }

    const permitted = isRouteAllowed(pathname, permissions, isAdmin);
    
    if (!permitted) {
      const url = request.nextUrl.clone();
      url.pathname = '/dashboard';
      url.searchParams.set('access_denied', '1');
      const redirectResponse = NextResponse.redirect(url);

      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie.name, cookie.value);
      });

      return redirectResponse;
    }
  }

  return supabaseResponse;
}

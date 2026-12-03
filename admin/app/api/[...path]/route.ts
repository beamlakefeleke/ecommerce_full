import { NextRequest, NextResponse } from "next/server";

import { backendRaw } from "@/lib/api/server";

/**
 * BFF proxy. The browser calls same-origin `/api/<backend path>`; this handler forwards
 * to the NestJS backend with the admin Bearer token injected from the httpOnly cookie,
 * so the JWT never reaches client JavaScript. Responses are streamed, so signed KYC
 * document downloads and other binaries pass through untouched.
 *
 * The `/api/auth/*` routes are handled by their own dedicated handlers and are excluded
 * here so this catch-all never shadows them.
 */

const RESERVED = new Set(["auth"]);

function buildQuery(req: NextRequest): Record<string, string> {
  const query: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    query[key] = value;
  });
  return query;
}

/** Forward relevant request headers (content-type, zone/module context, localization). */
function forwardHeaders(req: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {};
  const passthrough = [
    "content-type",
    "accept",
    "zoneid",
    "moduleid",
    "latitude",
    "longitude",
    "x-localization"
  ];
  for (const name of passthrough) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }
  return headers;
}

async function handle(req: NextRequest, segments: string[]): Promise<NextResponse> {
  if (segments.length === 0 || RESERVED.has(segments[0])) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const path = "/" + segments.join("/");
  const method = req.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";

  // Stream the raw body through (supports JSON and multipart file uploads alike).
  const body = hasBody ? await req.arrayBuffer() : undefined;

  const res = await backendRaw({
    method,
    path,
    query: buildQuery(req),
    headers: forwardHeaders(req),
    body: body && body.byteLength > 0 ? body : undefined
  });

  // Mirror status, content-type and content-disposition (for file downloads).
  const responseHeaders = new Headers();
  const copy = ["content-type", "content-disposition", "cache-control"];
  for (const name of copy) {
    const value = res.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  return new NextResponse(res.body, { status: res.status, headers: responseHeaders });
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return handle(req, path);
}
export async function POST(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return handle(req, path);
}
export async function PUT(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return handle(req, path);
}
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return handle(req, path);
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return handle(req, path);
}

import { connection } from "next/server";

export async function GET() {
  await connection();
  const fingerprints = process.env.ANDROID_APP_LINK_SHA256?.split(",").map((value) => value.trim()).filter(Boolean) ?? [];
  if (!fingerprints.length || fingerprints.some((value) => !/^(?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/.test(value))) {
    return Response.json({ error: "Android app links are not configured." }, { status: 503 });
  }
  return Response.json([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: "com.arcurate.mobile", sha256_cert_fingerprints: fingerprints },
  }]);
}

import { connection } from "next/server";

export async function GET() {
  await connection();
  const team = process.env.IOS_APP_LINK_TEAM_ID;
  const bundle = process.env.IOS_APP_LINK_BUNDLE_ID;
  if (!team || !/^[A-Z0-9]{10}$/.test(team) || !bundle || !/^[A-Za-z0-9.-]+$/.test(bundle)) {
    return Response.json({ error: "iOS universal links are not configured." }, { status: 503 });
  }
  return Response.json({
    applinks: { apps: [], details: [{ appID: `${team}.${bundle}`, paths: ["/attend"] }] },
  });
}

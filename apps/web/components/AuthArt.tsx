import { HierarchySquare3 } from "iconsax-react";

// The picture beside the sign-in forms: a wall of simple shapes in the same four
// colours as the dashboard's summary cards, so it follows the light and dark theme.
//
// Each tile is three letters: colour, shape, and how many quarter turns.
// Colours: v violet, t teal, b blue, a amber.
// Shapes: q quarter circle, h half circle, c circle, r ring, s bars, d dots,
//         l lines, w two leaves, o empty. A dot (.) leaves room for the logo.
const WALL = [
  "vq0 vq1 ts0 bo0 ah0 vl0",
  "vq3 ac0 tq2 bq3 br0 vq1",
  "bd0 th1 ... ... vw0 aq2",
  "aq1 bl1 ... ... tq0 bh3",
  "tr0 vw1 ah2 bs0 tq3 vd0",
  "bq2 tq0 vq3 vq0 ac0 bl0",
  "as0 bh0 vq2 vq1 td0 vq2",
  "vl1 vr0 bw0 th3 bq1 as0",
];
const TINTS: Record<string, string> = { v: "tint-violet", t: "tint-teal", b: "tint-blue", a: "tint-amber" };
const SPOTS = [22, 50, 78];

function Shape({ kind }: { kind: string }) {
  switch (kind) {
    case "q": return <path d="M0 0H100A100 100 0 0 1 0 100Z" />;
    case "h": return <path d="M0 50A50 50 0 0 1 100 50Z" />;
    case "c": return <circle cx="50" cy="50" r="30" />;
    case "r": return <circle cx="50" cy="50" r="30" fill="none" stroke="var(--tint-icon)" strokeWidth="16" />;
    case "s": return <path d="M16 84V58H32V84ZM42 84V38H58V84ZM68 84V18H84V84Z" />;
    case "d": return <>{SPOTS.flatMap((x) => SPOTS.map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="6" />))}</>;
    case "l": return <path d="M0 16H100V24H0ZM0 46H100V54H0ZM0 76H100V84H0Z" />;
    case "w": return <path d="M0 0A50 50 0 0 1 50 50A50 50 0 0 1 0 0ZM50 50A50 50 0 0 1 100 100A50 50 0 0 1 50 50ZM100 0A50 50 0 0 1 50 50A50 50 0 0 1 100 0ZM0 100A50 50 0 0 1 50 50A50 50 0 0 1 0 100Z" />;
    default: return null;
  }
}

export default function AuthArt() {
  return (
    <svg className="auth-art" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {WALL.flatMap((line, row) => line.split(" ").map((tile, column) => {
        const [tint, kind, turns] = tile;
        if (tint === ".") return null;
        return (
          // A picture inside the picture, so a turning shape is cut off at the edge of its tile.
          <svg key={`${row}-${column}`} className={TINTS[tint]} x={column * 100} y={row * 100} width="100.5" height="100.5">
            <rect width="100%" height="100%" fill="var(--tint-bg)" />
            <g transform={`rotate(${Number(turns) * 90} 50 50)`} fill="var(--tint-icon)">
              {/* Quarter circles turn now and then, never all at once. */}
              <g className={kind === "q" ? "auth-turn" : undefined} style={{ animationDelay: `${((row * 5 + column * 3) % 11) * -2}s` }}>
                {kind === "q" && <rect width="100" height="100" fill="none" />}
                <Shape kind={kind} />
              </g>
            </g>
          </svg>
        );
      }))}
      <g transform="translate(200 200)">
        <rect width="200.5" height="200.5" fill="var(--logo-color)" />
        <g transform="translate(35 35)"><HierarchySquare3 size={130} variant="Bold" color="#ffffff" /></g>
      </g>
    </svg>
  );
}

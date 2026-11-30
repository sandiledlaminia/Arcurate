export const APPEARANCE_COLORS = ["original", "red", "blue", "green", "purple", "orange"] as const;
export const CORNER_STYLES = ["square", "rounded"] as const;

export type Appearance = {
  color: (typeof APPEARANCE_COLORS)[number];
  corners: (typeof CORNER_STYLES)[number];
};

export const DEFAULT_APPEARANCE: Appearance = { color: "original", corners: "square" };

export function needsCompanySetup(tenant: Record<string, unknown>, appearanceExists: boolean): boolean {
  return tenant.setupRequired === true && !appearanceExists;
}

export function parseAppearance(data: Record<string, unknown> | null): Appearance {
  if (data === null) return { ...DEFAULT_APPEARANCE };
  if (!APPEARANCE_COLORS.some((color) => color === data.color)
      || !CORNER_STYLES.some((corners) => corners === data.corners)) {
    throw new Error("Saved company appearance settings are invalid.");
  }
  return { color: data.color as Appearance["color"], corners: data.corners as Appearance["corners"] };
}

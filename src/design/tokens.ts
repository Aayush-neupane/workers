/**
 * Sajilo Damak design tokens — the single source of truth.
 *
 * Platform-neutral: the CSS variables in `src/styles/tokens.css` are
 * generated from this object, and a future React Native app imports the
 * same object. Never hardcode a colour, space, radius or font size in a
 * component.
 */

export const tokens = {
  color: {
    paper: "#FFFFFF",
    surface: "#FFFFFF",
    surface2: "#F5F6F6",
    ink: "#1F2022",
    ink2: "#4F5257",
    muted: "#6E7378",
    line: "#EFEFEF",
    lineStrong: "#DDE0E2",
    controlLine: "#A9AFB3",
    brand900: "#04222F",
    brand700: "#07344A",
    brick500: "#009FD9",
    brick600: "#007AA0",
    brick300: "#7CDCFD",
    brick100: "#EAF6FA",
    success: "#0E7C5A",
    success100: "#E3F5EE",
    danger: "#B42318",
    danger100: "#FEE4E2",
    info: "#07344A",
    info100: "#EAF6FA",
    gold: "#FFB400",
    white: "#FFFFFF",
  },
  space: {
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    5: 20,
    6: 24,
    8: 32,
    10: 40,
    12: 48,
    16: 64,
    20: 80,
  },
  radius: {
    sm: 8,
    md: 10,
    lg: 16,
    full: 999,
  },
  type: {
    displayXl: { size: 34, line: 40, desktopSize: 48, desktopLine: 52 },
    displayLg: { size: 28, line: 34, desktopSize: 44, desktopLine: 48 },
    title: { size: 22, line: 28, desktopSize: 28, desktopLine: 34 },
    heading: { size: 18, line: 24, desktopSize: 22, desktopLine: 28 },
    body: { size: 16, line: 24, desktopSize: 16, desktopLine: 26 },
    bodySm: { size: 14, line: 20, desktopSize: 14, desktopLine: 22 },
    caption: { size: 12, line: 16, desktopSize: 12, desktopLine: 18 },
    priceLg: { size: 24, line: 28, desktopSize: 28, desktopLine: 32 },
    price: { size: 18, line: 22, desktopSize: 20, desktopLine: 24 },
    monoLabel: { size: 12, line: 16, desktopSize: 12, desktopLine: 16 },
  },
  motion: {
    fast: 160,
    base: 220,
    sheet: 260,
    ease: [0.22, 1, 0.36, 1],
  },
  layout: {
    gutterMobile: 16,
    gutterTablet: 24,
    gutterDesktop: 32,
    sectionMobile: 40,
    sectionDesktop: 80,
    cardPaddingMobile: 16,
    cardPaddingDesktop: 20,
    fieldGap: 16,
    bottomNavHeight: 64,
    touchTarget: 44,
    primaryTouch: 48,
    maxWidth: 1200,
    adminMaxWidth: 1440,
    readingWidth: 720,
  },
  breakpoint: {
    small: 360,
    mobile: 390,
    tablet: 768,
    desktop: 1024,
    wide: 1440,
  },
} as const;

export type Tokens = typeof tokens;

function kebab(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .replace(/([a-z])([0-9])/g, "$1-$2")
    .toLowerCase();
}

function collect(value: unknown, prefix: string, lines: string[], unit: string): void {
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (entry !== null && typeof entry === "object" && !Array.isArray(entry)) {
      collect(entry, `${prefix}${kebab(key)}-`, lines, unit);
      continue;
    }
    if (Array.isArray(entry)) {
      lines.push(`  --${prefix}${kebab(key)}: ${entry.join(", ")};`);
      continue;
    }
    lines.push(`  --${prefix}${kebab(key)}: ${String(entry)}${unit};`);
  }
}

/**
 * Renders `src/styles/tokens.css`. Run `npm run tokens:gen` after a token
 * change; `tests/unit/tokens.test.ts` fails if the file drifts.
 */
export function tokensToCss(): string {
  const groups: Array<[string, unknown, string, string]> = [
    ["Colour", tokens.color, "", ""],
    ["Space", tokens.space, "space-", "px"],
    ["Radius", tokens.radius, "radius-", "px"],
    ["Type", tokens.type, "type-", "px"],
    ["Motion", tokens.motion, "motion-", "ms"],
    ["Layout", tokens.layout, "layout-", "px"],
    ["Breakpoint", tokens.breakpoint, "breakpoint-", "px"],
  ];

  const lines: string[] = [
    "/* Generated from src/design/tokens.ts — do not edit by hand. */",
    "/* Run: npm run tokens:gen */",
    "",
    ":root {",
  ];

  groups.forEach(([label, group, prefix, unit], index) => {
    if (index > 0) lines.push("");
    lines.push(`  /* ${label} */`);
    collect(group, prefix, lines, unit);
  });

  lines.push("}", "");
  return lines.join("\n");
}

/**
 * Sajilo DMK design tokens — the single source of truth.
 *
 * Platform-neutral: the CSS variables in `src/styles/tokens.css` are
 * generated from this object, and a future React Native app imports the
 * same object. Never hardcode a colour, space, radius or font size in a
 * component.
 */

const brand700Const = "#15613F" as const;
const brick500Const = "#D99A2B" as const;

export const tokens = {
  color: {
    paper: "#F7F4ED",
    surface: "#FFFDF9",
    surface2: "#F0ECE1",
    ink: "#141C17",
    ink2: "#5C655E",
    muted: "#6B6459",
    line: "#E2DACB",
    lineStrong: "#CFC5B2",
    controlLine: "#B4A996",
    brand900: "#0B1F16",
    brand700: brand700Const,
    brick500: brick500Const,
    brick600: "#A8761A",
    brick300: "#F2C76A",
    brick100: "#FBEECB",
    success: brand700Const,
    success100: "#E3F0E5",
    danger: "#A3271F",
    danger100: "#FBE7E3",
    info: "#3F4A42",
    info100: "#EAE4D5",
    gold: brick500Const,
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

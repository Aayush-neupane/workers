import type { PricingModel } from "@prisma/client";

/**
 * M1 demo catalog: six Damak categories and fourteen services with fixed
 * prices in paisa. Prices are realistic launch placeholders, not quotes.
 */

export type SeedCategory = {
  slug: string;
  name: string;
  nameNe: string;
  summary: string;
  sortOrder: number;
};

export type SeedService = {
  slug: string;
  category: string;
  name: string;
  nameNe: string;
  summary: string;
  description: string;
  pricingModel: PricingModel;
  basePricePaisa: number;
  durationMinutes: number;
  inclusions: string[];
  exclusions: string[];
  requiredItems: string[];
  sortOrder: number;
};

export const seedCategories: SeedCategory[] = [
  {
    slug: "electrical",
    name: "Electrical",
    nameNe: "बिजुली",
    summary: "Fans, lights, switches and wiring by a document-checked electrician.",
    sortOrder: 1,
  },
  {
    slug: "plumbing",
    name: "Plumbing",
    nameNe: "प्लम्बिङ",
    summary: "Leaks, taps, flush tanks and blocked lines fixed at a known price.",
    sortOrder: 2,
  },
  {
    slug: "cleaning",
    name: "Cleaning",
    nameNe: "सफाई",
    summary: "Deep cleaning for homes, kitchens and bathrooms with a fixed quote.",
    sortOrder: 3,
  },
  {
    slug: "appliance",
    name: "Appliance repair",
    nameNe: "उपकरण मर्मत",
    summary: "Washing machines, refrigerators and small appliances repaired at home.",
    sortOrder: 4,
  },
  {
    slug: "painting",
    name: "Painting",
    nameNe: "रङ",
    summary: "Room repaints and wall touch-ups with clean, careful work.",
    sortOrder: 5,
  },
  {
    slug: "carpentry",
    name: "Carpentry",
    nameNe: "सिकर्मी",
    summary: "Locks, doors, shelves and furniture assembly by a verified carpenter.",
    sortOrder: 6,
  },
];

export const seedServices: SeedService[] = [
  {
    slug: "ceiling-fan-installation",
    category: "electrical",
    name: "Ceiling fan installation",
    nameNe: "सिलिङ फ्यान जडान",
    summary: "Fan mounted, wired and tested, including the regulator.",
    description:
      "An electrician mounts your ceiling fan on an existing hook or bracket, connects the wiring and regulator, and tests all three speeds before leaving. Bring your own fan or ask the pro to source a standard model.",
    pricingModel: "FIXED",
    basePricePaisa: 80000,
    durationMinutes: 60,
    inclusions: [
      "Mounting on an existing hook or bracket",
      "Wiring to the existing point",
      "Regulator connection and speed test",
    ],
    exclusions: ["New concealed wiring", "Fan and regulator cost", "False-ceiling cutting"],
    requiredItems: ["Fan, blades and regulator", "Access to the switchboard"],
    sortOrder: 1,
  },
  {
    slug: "switchboard-repair",
    category: "electrical",
    name: "Switchboard repair",
    nameNe: "स्विचबोर्ड मर्मत",
    summary: "Loose switches, sparking sockets and dead points made safe again.",
    description:
      "Covers diagnosis and repair of one switchboard: tightening loose connections, replacing up to two switches or sockets from stock, and checking the point is safe. Extra fittings are billed at cost with your approval.",
    pricingModel: "STARTING",
    basePricePaisa: 60000,
    durationMinutes: 45,
    inclusions: [
      "Diagnosis of one switchboard",
      "Tightening and re-terminating connections",
      "Safety check of the circuit",
    ],
    exclusions: ["Replacement switches and sockets", "Wall chasing or new conduit"],
    requiredItems: ["Access to the main switch"],
    sortOrder: 2,
  },
  {
    slug: "light-point-wiring",
    category: "electrical",
    name: "New light point wiring",
    nameNe: "नयाँ लाइट पोइन्ट वायरिङ",
    summary: "One new light point wired from the nearest existing circuit.",
    description:
      "Adds one light point from the nearest existing circuit, including conduit up to three metres, a standard holder and a switch. Longer runs or concealed work are quoted before the pro starts.",
    pricingModel: "FIXED",
    basePricePaisa: 120000,
    durationMinutes: 120,
    inclusions: ["Up to 3 m of conduit and wire", "Standard holder and switch", "Testing and labelling"],
    exclusions: ["Chasing a concrete wall", "Light fitting cost", "Work on a shared meter line"],
    requiredItems: ["Access to the ceiling or wall route"],
    sortOrder: 3,
  },
  {
    slug: "tap-and-mixer-repair",
    category: "plumbing",
    name: "Tap and mixer repair",
    nameNe: "धारा र मिक्सर मर्मत",
    summary: "Dripping taps, stiff handles and leaking joints fixed in one visit.",
    description:
      "A plumber repairs one tap or mixer: replacing washers, O-rings or a cartridge from stock, resealing the joint and testing for leaks. If the body is cracked, the replacement part is quoted first.",
    pricingModel: "FIXED",
    basePricePaisa: 50000,
    durationMinutes: 45,
    inclusions: ["One tap or mixer repaired", "Washers and O-rings", "Leak test"],
    exclusions: ["New tap or mixer", "Concealed pipe repair"],
    requiredItems: ["Access to the water shut-off valve"],
    sortOrder: 1,
  },
  {
    slug: "toilet-flush-repair",
    category: "plumbing",
    name: "Toilet flush repair",
    nameNe: "ट्वाइलेट फ्लस मर्मत",
    summary: "Running, weak or stuck flush fixed with standard fittings.",
    description:
      "Covers repair of one cistern: adjusting or replacing the flush valve, inlet valve or handle from standard stock, then checking the fill level and that the flush stops cleanly.",
    pricingModel: "FIXED",
    basePricePaisa: 70000,
    durationMinutes: 60,
    inclusions: ["Cistern diagnosis", "Standard valve or handle replacement", "Fill-level adjustment"],
    exclusions: ["New toilet or pan", "Concealed cistern work", "Tile removal"],
    requiredItems: ["Access to the cistern and shut-off valve"],
    sortOrder: 2,
  },
  {
    slug: "two-bhk-deep-clean",
    category: "cleaning",
    name: "2BHK deep clean",
    nameNe: "२ बेडरुम गहिरो सफाई",
    summary: "Top-to-bottom clean for a two-bedroom home, up to four hours.",
    description:
      "Two cleaners work through a two-bedroom home: floors, kitchen surfaces, bathrooms, windows and balcony. Heavy stains and post-renovation debris need a separate quote.",
    pricingModel: "FIXED",
    basePricePaisa: 450000,
    durationMinutes: 240,
    inclusions: [
      "Floors, skirting and stairs",
      "Kitchen counters and cabinet exteriors",
      "Two bathrooms",
      "Window glass and balcony",
    ],
    exclusions: ["Interior cabinets and cupboards", "Post-renovation debris", "Sofa and carpet shampoo"],
    requiredItems: ["Water and power supply", "Access to all rooms"],
    sortOrder: 1,
  },
  {
    slug: "kitchen-deep-clean",
    category: "cleaning",
    name: "Kitchen deep clean",
    nameNe: "भान्सा गहिरो सफाई",
    summary: "Grease, chimney exterior and cabinet fronts cleaned in three hours.",
    description:
      "A focused kitchen clean: degreasing the hob and backsplash, cleaning cabinet fronts, the sink, the chimney exterior and the floor. Interior shelves can be added on request.",
    pricingModel: "FIXED",
    basePricePaisa: 220000,
    durationMinutes: 180,
    inclusions: ["Hob, backsplash and counter", "Sink and tap", "Cabinet fronts", "Chimney exterior", "Floor"],
    exclusions: ["Inside the chimney duct", "Interior shelves", "Pest control"],
    requiredItems: ["Water and power supply"],
    sortOrder: 2,
  },
  {
    slug: "bathroom-deep-clean",
    category: "cleaning",
    name: "Bathroom deep clean",
    nameNe: "बाथरुम गहिरो सफाई",
    summary: "Scale, grout and fittings cleaned and disinfected.",
    description:
      "One bathroom cleaned end to end: tiles and grout, glass, fittings, exhaust fan cover and floor, finished with a disinfectant wipe-down.",
    pricingModel: "FIXED",
    basePricePaisa: 150000,
    durationMinutes: 120,
    inclusions: ["Tiles and grout", "Fittings and mirror", "Exhaust fan cover", "Disinfection"],
    exclusions: ["Drain unblocking", "Tile re-grouting", "Ceiling work above 2.4 m"],
    requiredItems: ["Water supply"],
    sortOrder: 3,
  },
  {
    slug: "washing-machine-repair",
    category: "appliance",
    name: "Washing machine repair",
    nameNe: "वासिङ मेसिन मर्मत",
    summary: "Drain, spin and control faults diagnosed at home.",
    description:
      "A technician diagnoses one front-load or top-load machine, fixes common drain, spin and control faults, and confirms the repair with a test cycle. Parts are quoted before fitting.",
    pricingModel: "STARTING",
    basePricePaisa: 100000,
    durationMinutes: 90,
    inclusions: ["On-site diagnosis", "Labour for one fault", "Test cycle"],
    exclusions: ["Spare parts", "Board replacement", "Machines older than ten years"],
    requiredItems: ["Machine, power and water supply"],
    sortOrder: 1,
  },
  {
    slug: "refrigerator-repair",
    category: "appliance",
    name: "Refrigerator repair",
    nameNe: "फ्रिज मर्मत",
    summary: "Cooling, gas and thermostat problems checked and fixed.",
    description:
      "Covers diagnosis of one refrigerator: cooling loss, unusual noise, thermostat or defrost faults. Gas refilling and compressor work are quoted separately after inspection.",
    pricingModel: "STARTING",
    basePricePaisa: 120000,
    durationMinutes: 90,
    inclusions: ["On-site diagnosis", "Labour for one fault", "Cooling test"],
    exclusions: ["Gas refill", "Compressor", "Spare parts"],
    requiredItems: ["Fridge, power supply and clear access"],
    sortOrder: 2,
  },
  {
    slug: "one-room-repaint",
    category: "painting",
    name: "One room repaint",
    nameNe: "एक कोठा रङ",
    summary: "One room up to 120 sq ft repainted in a single visit.",
    description:
      "A painter preps and repaints one room up to 120 sq ft with two coats of emulsion on walls and one on the ceiling. Furniture is moved to the centre and covered; paint is billed at cost.",
    pricingModel: "FIXED",
    basePricePaisa: 650000,
    durationMinutes: 240,
    inclusions: ["Surface prep and putty touch-up", "Two coats on walls", "One coat on ceiling", "Masking and cleanup"],
    exclusions: ["Paint and primer cost", "Wallpaper removal", "Rooms above 120 sq ft"],
    requiredItems: ["Access to the room", "Approved paint choice"],
    sortOrder: 1,
  },
  {
    slug: "wall-putty-touch-up",
    category: "painting",
    name: "Wall putty and touch-up",
    nameNe: "भित्ता पुट्टी",
    summary: "Cracks and patches filled, sanded and primed for painting.",
    description:
      "Repairs up to ten square metres of wall: filling cracks and nail holes, sanding smooth, and applying primer so the wall is ready for paint. Painting itself is a separate service.",
    pricingModel: "FIXED",
    basePricePaisa: 350000,
    durationMinutes: 180,
    inclusions: ["Up to 10 sq m of patching", "Sanding", "Primer coat", "Dust cleanup"],
    exclusions: ["Paint coats", "Structural crack repair", "Damp treatment"],
    requiredItems: ["Access to the wall area"],
    sortOrder: 2,
  },
  {
    slug: "door-lock-replacement",
    category: "carpentry",
    name: "Door lock replacement",
    nameNe: "ढोका ताल्चा परिवर्तन",
    summary: "Old lock removed and a new one fitted and aligned.",
    description:
      "A carpenter removes the old lock, fits a replacement of the same size, aligns the strike plate and checks the door closes cleanly. The lock itself is billed at cost.",
    pricingModel: "FIXED",
    basePricePaisa: 90000,
    durationMinutes: 60,
    inclusions: ["Old lock removal", "New lock fitting", "Alignment test"],
    exclusions: ["Lock cost", "Door frame repair", "Metal door cutting"],
    requiredItems: ["Replacement lock"],
    sortOrder: 1,
  },
  {
    slug: "furniture-assembly",
    category: "carpentry",
    name: "Furniture assembly",
    nameNe: "फर्निचर जोडाई",
    summary: "Flat-pack beds, wardrobes and tables assembled and levelled.",
    description:
      "A carpenter assembles flat-pack furniture with the fittings supplied, levels it and cleans up the packaging. Charged by the hour, with a one-hour minimum.",
    pricingModel: "HOURLY",
    basePricePaisa: 90000,
    durationMinutes: 60,
    inclusions: ["Assembly with supplied fittings", "Levelling", "Packaging cleanup"],
    exclusions: ["Missing or damaged parts", "Wall mounting", "Custom carpentry"],
    requiredItems: ["Flat-pack boxes and fittings", "Floor space to work"],
    sortOrder: 2,
  },
];

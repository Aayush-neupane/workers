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
  summaryNe: string;
  sortOrder: number;
};

export type SeedService = {
  slug: string;
  category: string;
  name: string;
  nameNe: string;
  summary: string;
  summaryNe: string;
  description: string;
  descriptionNe: string;
  inclusionsNe?: string[];
  exclusionsNe?: string[];
  requiredItemsNe?: string[];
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
    summaryNe: "फ्यान, बत्ती, स्विच र वायरिङ कागजात-जाँचिएका इलेक्ट्रिसियनबाट।",
    sortOrder: 1,
  },
  {
    slug: "plumbing",
    name: "Plumbing",
    nameNe: "प्लम्बिङ",
    summary: "Leaks, taps, flush tanks and blocked lines fixed at a known price.",
    summaryNe: "चुहावट, धारा, फ्लस ट्याङ्की र बन्द लाइन तोकिएको मूल्यमा मर्मत।",
    sortOrder: 2,
  },
  {
    slug: "cleaning",
    name: "Cleaning",
    nameNe: "सफाई",
    summary: "Deep cleaning for homes, kitchens and bathrooms with a fixed quote.",
    summaryNe: "घर, भान्सा र बाथरुमको तोकिएको कोटमा गहिरो सफाइ।",
    sortOrder: 3,
  },
  {
    slug: "appliance",
    name: "Appliance repair",
    nameNe: "उपकरण मर्मत",
    summary: "Washing machines, refrigerators and small appliances repaired at home.",
    summaryNe: "वासिङ मेसिन, फ्रिज र साना उपकरण घरमै मर्मत।",
    sortOrder: 4,
  },
  {
    slug: "painting",
    name: "Painting",
    nameNe: "रङ",
    summary: "Room repaints and wall touch-ups with clean, careful work.",
    summaryNe: "सफा, हेरचाहसहितको कोठा रङ र भित्ता टच-अप।",
    sortOrder: 5,
  },
  {
    slug: "carpentry",
    name: "Carpentry",
    nameNe: "सिकर्मी",
    summary: "Locks, doors, shelves and furniture assembly by a verified carpenter.",
    summaryNe: "ताल्चा, ढोका, सेल्फ र फर्निचर जोडाइ प्रमाणित सिकर्मीबाट।",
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
    summaryNe: "रेगुलेटरसहित फ्यान जडान, वायरिङ र परीक्षण।",
    description:
      "An electrician mounts your ceiling fan on an existing hook or bracket, connects the wiring and regulator, and tests all three speeds before leaving. Bring your own fan or ask the pro to source a standard model.",
    descriptionNe: "इलेक्ट्रिसियनले तपाईंको सिलिङ फ्यान रहेको हुक वा ब्राकेटमा जडान गर्छ, वायरिङ र रेगुलेटर जोड्छ, र जानुअघि तीनै गति परीक्षण गर्छ। आफ्नो फ्यान ल्याउनुहोस् वा प्रोलेलाई मानक मोडेल ल्याउन भन्नुहोस्।",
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
    summaryNe: "खुकुलो स्विच, झिल्कने सकेट र मृत पोइन्ट फेरि सुरक्षित।",
    description:
      "Covers diagnosis and repair of one switchboard: tightening loose connections, replacing up to two switches or sockets from stock, and checking the point is safe. Extra fittings are billed at cost with your approval.",
    descriptionNe: "एउटा स्विचबोर्डको निदान र मर्मत: खुकुला जडान कसेर, स्टकबाट दुईसम्म स्विच वा सकेट बदलेर, र पोइन्ट सुरक्षित छ भनी जाँचेर। थप फिटिङ तपाईंको स्वीकृतिमा लागतमा बिल हुन्छ।",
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
    summaryNe: "नजिकको रहेको सर्किटबाट एउटा नयाँ लाइट पोइन्ट वायरिङ।",
    description:
      "Adds one light point from the nearest existing circuit, including conduit up to three metres, a standard holder and a switch. Longer runs or concealed work are quoted before the pro starts.",
    descriptionNe: "नजिकको रहेको सर्किटबाट एउटा लाइट पोइन्ट थपिन्छ, तीन मिटरसम्म कन्ड्युट, मानक होल्डर र स्विचसहित। लामो दूरी वा छिपेको काम प्रो सुरु गर्नुअघि कोट गरिन्छ।",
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
    summaryNe: "चुहिने धारा, कडा ह्यान्डल र चुहिने जोर्नी एकै भेटमा मर्मत।",
    description:
      "A plumber repairs one tap or mixer: replacing washers, O-rings or a cartridge from stock, resealing the joint and testing for leaks. If the body is cracked, the replacement part is quoted first.",
    descriptionNe: "प्लम्बरले एउटा धारा वा मिक्सर मर्मत गर्छ: स्टकबाट वासर, O-रिङ वा कार्ट्रिज बदलेर, जोर्नी सिल गरेर र चुहावट परीक्षण गरेर। बडी फुटेको भए, बदल्ने पार्ट पहिले कोट गरिन्छ।",
    pricingModel: "CUSTOM_QUOTE",
    basePricePaisa: 0,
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
    summaryNe: "चालु रहने, कमजोर वा अड्किने फ्लस मानक फिटिङले मर्मत।",
    description:
      "Covers repair of one cistern: adjusting or replacing the flush valve, inlet valve or handle from standard stock, then checking the fill level and that the flush stops cleanly.",
    descriptionNe: "एउटा सिस्टर्नको मर्मत: मानक स्टकबाट फ्लस भल्भ, इनलेट भल्भ वा ह्यान्डल मिलाएर वा बदलेर, त्यसपछि भर्ने तह जाँचेर फ्लस सफासँग बन्द भएको पुष्टि गर्छ।",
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
    summaryNe: "दुई-बेडरुम घरको माथिदेखि तलसम्म सफाइ, चार घण्टासम्म।",
    description:
      "Two cleaners work through a two-bedroom home: floors, kitchen surfaces, bathrooms, windows and balcony. Heavy stains and post-renovation debris need a separate quote.",
    descriptionNe: "दुई जना सफाइकर्मीले दुई-बेडरुम घरमा काम गर्छन्: भुइँ, भान्साका सतह, बाथरुम, झ्याल र बाल्कोनी। भारी दाग र रेनोभेसनपछि बाँकीका लागि छुट्टै कोट चाहिन्छ।",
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
    summaryNe: "ग्रीस, चिम्नी बाहिरी भाग र क्याबिनेट अगाडि तीन घण्टामा सफाइ।",
    description:
      "A focused kitchen clean: degreasing the hob and backsplash, cleaning cabinet fronts, the sink, the chimney exterior and the floor. Interior shelves can be added on request.",
    descriptionNe: "केन्द्रित भान्सा सफाइ: हब र ब्याकस्प्लास ग्रीस हटाएर, क्याबिनेट अगाडि, सिङ्क, चिम्नीको बाहिरी भाग र भुइँ सफा गरेर। भित्री सेल्फ अनुरोधमा थप्न सकिन्छ।",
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
    summaryNe: "स्केल, ग्राउट र फिटिङ सफा गरेर कीटाणुनाशक।",
    description:
      "One bathroom cleaned end to end: tiles and grout, glass, fittings, exhaust fan cover and floor, finished with a disinfectant wipe-down.",
    descriptionNe: "एउटा बाथरुम अन्त्यदेखि अन्त्यसम्म सफाइ: टायल र ग्राउट, सिसा, फिटिङ, एक्ज्हस्ट फ्यान कभर र भुइँ, अन्त्यमा कीटाणुनाशक पुछाइ।",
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
    summaryNe: "ड्रेन, स्पिन र नियन्त्रण दोष घरमै निदान।",
    description:
      "A technician diagnoses one front-load or top-load machine, fixes common drain, spin and control faults, and confirms the repair with a test cycle. Parts are quoted before fitting.",
    descriptionNe: "टेक्निसियनले एउटा फ्रन्ट-लोड वा टप-लोड मेसिन निदान गर्छ, सामान्य ड्रेन, स्पिन र नियन्त्रण दोष मिलाउँछ, र परीक्षण साइकलले मर्मत पुष्टि गर्छ। पार्ट जडानअघि कोट गरिन्छ।",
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
    summaryNe: "कूलिङ, ग्यास र थर्मोस्ट्याट समस्या जाँच र मर्मत।",
    description:
      "Covers diagnosis of one refrigerator: cooling loss, unusual noise, thermostat or defrost faults. Gas refilling and compressor work are quoted separately after inspection.",
    descriptionNe: "एउटा फ्रिजको निदान: कूलिङ कम हुनु, असामान्य आवाज, थर्मोस्ट्याट वा डिफ्रस्ट दोष। ग्यास भर्ने र कम्प्रेसर काम निरीक्षणपछि छुट्टै कोट गरिन्छ।",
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
    summaryNe: "१२० वर्ग फिटसम्म एउटा कोठा एकै भेटमा रङ।",
    description:
      "A painter preps and repaints one room up to 120 sq ft with two coats of emulsion on walls and one on the ceiling. Furniture is moved to the centre and covered; paint is billed at cost.",
    descriptionNe: "पेन्टरले १२० वर्ग फिटसम्म एउटा कोठा तयार गरी इमल्सनका दुई कोट भित्तामा र एक कोट सिलिङमा रङ गर्छ। फर्निचर बीचमा सारेर छोपिन्छ; रङ लागतमा बिल हुन्छ।",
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
    summaryNe: "चर्केको र टालो भरेर, घोटेर र रङका लागि प्राइम गरिन्छ।",
    description:
      "Repairs up to ten square metres of wall: filling cracks and nail holes, sanding smooth, and applying primer so the wall is ready for paint. Painting itself is a separate service.",
    descriptionNe: "दस वर्ग मिटरसम्म भित्ता मर्मत: चर्को र किला प्वाल भरेर, चिल्लो घोटेर, भित्ता रङका लागि तयार हुने गरी प्राइमर लगाएर। रङ आफैं छुट्टै सेवा हो।",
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
    summaryNe: "पुरानो ताल्चा हटाएर नयाँ जडान र मिलान।",
    description:
      "A carpenter removes the old lock, fits a replacement of the same size, aligns the strike plate and checks the door closes cleanly. The lock itself is billed at cost.",
    descriptionNe: "सिकर्मीले पुरानो ताल्चा हटाउँछ, उही साइजको बदल लाउँछ, स्ट्राइक प्लेट मिलाउँछ र ढोका सफासँग बन्द हुन्छ भनी जाँच गर्छ। ताल्चा आफैं लागतमा बिल हुन्छ।",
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
    summaryNe: "फ्ल्याट-प्याक बेड, वार्डरोब र टेबल जोडाइ र लेभल मिलाइ।",
    description:
      "A carpenter assembles flat-pack furniture with the fittings supplied, levels it and cleans up the packaging. Charged by the hour, with a one-hour minimum.",
    descriptionNe: "सिकर्मीले दिइएका फिटिङले फ्ल्याट-प्याक फर्निचर जोड्छ, लेभल गर्छ र प्याकेजिङ सफा गर्छ। प्रति घण्टा बिल हुन्छ, एक घण्टा न्यूनतम।",
    pricingModel: "HOURLY",
    basePricePaisa: 90000,
    durationMinutes: 60,
    inclusions: ["Assembly with supplied fittings", "Levelling", "Packaging cleanup"],
    exclusions: ["Missing or damaged parts", "Wall mounting", "Custom carpentry"],
    requiredItems: ["Flat-pack boxes and fittings", "Floor space to work"],
    sortOrder: 2,
  },
];

/**
 * Demo pros for the M3 dispatch demo. These are seed accounts, not real
 * people: names are placeholders and ratings start empty (no invented
 * reviews). Each signs in with their phone and sees the job queue.
 */
export type SeedWorker = {
  phone: string;
  name: string;
  displayName: string;
  services: string[];
};

export const seedWorkers: SeedWorker[] = [
  {
    phone: "9800000101",
    name: "Bikash Tamang",
    displayName: "Bikash T.",
    services: ["tap-and-mixer-repair", "toilet-flush-repair", "switchboard-repair"],
  },
  {
    phone: "9800000102",
    name: "Suraj Rai",
    displayName: "Suraj R.",
    services: ["ceiling-fan-installation", "light-point-wiring", "switchboard-repair"],
  },
  {
    phone: "9800000103",
    name: "Mina Gurung",
    displayName: "Mina G.",
    services: ["two-bhk-deep-clean", "kitchen-deep-clean", "bathroom-deep-clean"],
  },
  {
    phone: "9800000104",
    name: "Dipesh Limbu",
    displayName: "Dipesh L.",
    services: ["washing-machine-repair", "refrigerator-repair", "furniture-assembly"],
  },
];

/** The office account used for the dispatch queue demo. */
export const seedAdmin = {
  phone: "9800000000",
  name: "Sajilo Office",
};

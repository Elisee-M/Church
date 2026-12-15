import type { Space } from "@/types";

/**
 * Temporary preview data for the Properties space grid.
 * Set SHOW_DEMO_SPACES to false (or delete this file and its import) to remove it.
 */
export const SHOW_DEMO_SPACES = true;

export type DemoSpaceSeed = {
  id: string;
  code: string;
  name: string;
  category: Space["category"];
  status: Space["status"];
  sizeSqm: number;
  monthlyRent: number;
  description: string;
  tenantIndex?: number;
};

export const DEMO_SPACES: DemoSpaceSeed[] = [
  {
    id: "demo-space-sukisa-shop-a",
    code: "SK-SH-01",
    name: "Sukisa Shop A",
    category: "shop",
    status: "occupied",
    sizeSqm: 24,
    monthlyRent: 120000,
    description: "Corner shop facing the main entrance.",
    tenantIndex: 0,
  },
  {
    id: "demo-space-sukisa-office-2",
    code: "SK-OF-02",
    name: "Sukisa Office 2",
    category: "office",
    status: "occupied",
    sizeSqm: 32,
    monthlyRent: 180000,
    description: "Second-floor office with a street view.",
    tenantIndex: 1,
  },
  {
    id: "demo-space-sukisa-apartment-1",
    code: "SK-AP-01",
    name: "Sukisa Apartment 1",
    category: "apartment",
    status: "vacant",
    sizeSqm: 48,
    monthlyRent: 250000,
    description: "Two-bedroom apartment, ready for a new tenant.",
  },
  {
    id: "demo-space-sukisa-kiosk-b",
    code: "SK-KI-02",
    name: "Sukisa Kiosk B",
    category: "commercial",
    status: "vacant",
    sizeSqm: 12,
    monthlyRent: 75000,
    description: "Small kiosk near the courtyard.",
  },
];

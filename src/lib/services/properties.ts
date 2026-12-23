"use client";

import { createClient } from "@/lib/supabase/client";
import { requireActiveOrganizationId } from "@/lib/organizations/client";
import { refreshDatabase } from "./store";

function buildingError(error: { code?: string; message: string }) {
  if (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    error.message.includes("number_of_rooms")
  ) {
    return new Error(
      "The database is missing the building rooms column. Apply supabase/migrations/20261223000000_building_rooms.sql, then try again.",
    );
  }
  return new Error(error.message);
}

export async function createBuilding(input: {
  name: string;
  address: string;
  district?: string;
  city?: string;
  floorsCount: number;
  roomsCount: number;
  description?: string;
}) {
  const supabase = createClient();
  const organizationId = await requireActiveOrganizationId(supabase);
  const { data, error } = await supabase
    .from("buildings")
    .insert({
      organization_id: organizationId,
      name: input.name,
      address: input.address || null,
      description: input.description || null,
      number_of_floors: input.floorsCount ?? 0,
      number_of_rooms: input.roomsCount ?? 0,
    })
    .select("id")
    .single();
  if (error) throw buildingError(error);
  const buildingId = data.id as string;

  const floorsCount = input.floorsCount ?? 0;
  if (floorsCount > 0) {
    const floorRows = Array.from({ length: floorsCount }, (_, index) => ({
      building_id: buildingId,
      name: `Floor ${index + 1}`,
      floor_number: index + 1,
      description: null,
    }));
    const { error: floorError } = await supabase.from("floors").insert(floorRows);
    if (floorError) throw new Error(floorError.message);
  }

  await refreshDatabase();
  return buildingId;
}

export async function updateBuilding(
  id: string,
  input: Partial<{
    name: string;
    address: string;
    description: string;
    floorsCount: number;
    roomsCount: number;
  }>,
) {
  const supabase = createClient();
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.address !== undefined) patch.address = input.address;
  if (input.description !== undefined) patch.description = input.description;
  if (input.floorsCount !== undefined) patch.number_of_floors = input.floorsCount;
  if (input.roomsCount !== undefined) patch.number_of_rooms = input.roomsCount;
  const { error } = await supabase.from("buildings").update(patch).eq("id", id);
  if (error) throw buildingError(error);

  if (input.floorsCount !== undefined) {
    const { data: existing } = await supabase
      .from("floors")
      .select("floor_number")
      .eq("building_id", id);
    const existingNumbers = new Set((existing ?? []).map((floor: { floor_number: number }) => floor.floor_number));
    const missing = Array.from({ length: input.floorsCount }, (_, index) => index + 1).filter(
      (floorNumber) => !existingNumbers.has(floorNumber),
    );
    if (missing.length) {
      const { error: floorError } = await supabase.from("floors").insert(
        missing.map((floorNumber) => ({
          building_id: id,
          name: `Floor ${floorNumber}`,
          floor_number: floorNumber,
          description: null,
        })),
      );
      if (floorError) throw new Error(floorError.message);
    }
  }

  await refreshDatabase();
}

export async function createSpace(input: {
  buildingId: string;
  floorId: string;
  code: string;
  name: string;
  category: string;
  sizeSqm: number;
  monthlyRent: number;
  description?: string;
}) {
  const supabase = createClient();
  const { data: building } = await supabase
    .from("buildings")
    .select("organization_id")
    .eq("id", input.buildingId)
    .single();
  if (!building?.organization_id) throw new Error("Building not found.");
  const { error } = await supabase.from("spaces").insert({
    organization_id: building.organization_id,
    building_id: input.buildingId,
    floor_id: input.floorId,
    space_code: input.code,
    name: input.name,
    category: input.category,
    description: input.description || null,
    area: input.sizeSqm ?? null,
    default_rent_amount: input.monthlyRent ?? 0,
    occupancy_status: "vacant",
  });
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export async function updateSpace(
  id: string,
  input: Partial<{
    code: string;
    name: string;
    category: string;
    sizeSqm: number;
    monthlyRent: number;
    description: string;
  }>,
) {
  const supabase = createClient();
  const patch: Record<string, unknown> = {};
  if (input.code !== undefined) patch.space_code = input.code;
  if (input.name !== undefined) patch.name = input.name;
  if (input.category !== undefined) patch.category = input.category;
  if (input.sizeSqm !== undefined) patch.area = input.sizeSqm;
  if (input.monthlyRent !== undefined) patch.default_rent_amount = input.monthlyRent;
  if (input.description !== undefined) patch.description = input.description;
  const { error } = await supabase.from("spaces").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export async function updateSpaceStatus(id: string, status: "occupied" | "vacant" | "maintenance" | "reserved") {
  const supabase = createClient();
  const { error } = await supabase.from("spaces").update({ occupancy_status: status }).eq("id", id);
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export async function deleteBuilding(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from("buildings").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error(
        "This building still has agreements or invoices linked to its spaces. End them first, then delete the building.",
      );
    }
    throw new Error(error.message);
  }
  await refreshDatabase();
}

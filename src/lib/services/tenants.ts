"use client";

import { createClient } from "@/lib/supabase/client";
import { requireActiveOrganizationId } from "@/lib/organizations/client";
import { refreshDatabase } from "./store";
import { createTenantWithAccountAction } from "@/lib/actions/admin-tenants";

type TenantRoomInput = { floorId?: string; roomNumber?: string; monthlyRent?: number };

function roomsMonthlyTotal(rooms?: TenantRoomInput[]) {
  if (!rooms?.length) return undefined;
  const hasPerRoom = rooms.some((room) => typeof room.monthlyRent === "number" && room.monthlyRent > 0);
  if (!hasPerRoom) return undefined;
  return rooms.reduce((sum, room) => sum + (room.monthlyRent ?? 0), 0);
}

export async function createTenant(input: {
  type: "individual" | "company";
  name: string;
  contactName?: string;
  email: string;
  phone: string;
  altPhone?: string;
  nationalId?: string;
  tin?: string;
  companyReg?: string;
  address: string;
  buildingId?: string;
  floorId?: string;
  roomNumber?: string;
  roomNumbers?: string[];
  rooms?: TenantRoomInput[];
  monthlyRent?: number;
  roomsNeeded?: number;
  notes?: string;
}) {
  const supabase = createClient();
  const organizationId = await requireActiveOrganizationId(supabase);
  const { error } = await supabase.from("tenants").insert({
    organization_id: organizationId,
    tenant_type: input.type,
    full_name: input.name,
    company_name: input.type === "company" ? input.contactName || input.name : null,
    email: input.email || null,
    phone: input.phone || null,
    national_id: input.nationalId || null,
    company_tin: input.tin || null,
    address: input.address || null,
    building_id: input.buildingId || null,
    floor_id: input.floorId || null,
    room_number: (input.rooms?.map((room) => room.roomNumber).filter(Boolean) as string[] ?? input.roomNumbers ?? (input.roomNumber ? [input.roomNumber] : [])).filter(Boolean).join(", ") || null,
    rooms: input.rooms ?? null,
    monthly_rent: roomsMonthlyTotal(input.rooms) ?? input.monthlyRent ?? null,
    rooms_needed: input.roomsNeeded ?? null,
    emergency_contact_phone: input.altPhone || null,
    status: "active",
  });
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export async function updateTenant(
  id: string,
  input: Partial<{
    type: "individual" | "company";
    name: string;
    contactName?: string;
    email: string;
    phone: string;
    altPhone?: string;
    nationalId?: string;
    tin?: string;
    companyReg?: string;
    address: string;
    buildingId?: string;
    floorId?: string;
    roomNumber?: string;
    roomNumbers?: string[];
    rooms?: TenantRoomInput[];
    monthlyRent?: number;
    roomsNeeded?: number;
    notes?: string;
    status?: "active" | "inactive";
  }>,
) {
  const supabase = createClient();
  const patch: Record<string, unknown> = {};
  if (input.type !== undefined) patch.tenant_type = input.type;
  if (input.name !== undefined) patch.full_name = input.name;
  if (input.email !== undefined) patch.email = input.email;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.nationalId !== undefined) patch.national_id = input.nationalId;
  if (input.tin !== undefined) patch.company_tin = input.tin;
  if (input.address !== undefined) patch.address = input.address;
  if (input.buildingId !== undefined) patch.building_id = input.buildingId || null;
  if (input.floorId !== undefined) patch.floor_id = input.floorId || null;
  if (input.rooms !== undefined || input.roomNumbers !== undefined || input.roomNumber !== undefined) {
    const numbers = input.rooms?.map((room) => room.roomNumber).filter(Boolean) as string[] ??
      (input.roomNumbers && input.roomNumbers.length
        ? input.roomNumbers
        : input.roomNumber
          ? [input.roomNumber]
          : []);
    patch.room_number = numbers.filter(Boolean).join(", ") || null;
    if (input.rooms !== undefined) patch.rooms = input.rooms;
  }
  if (input.altPhone !== undefined) patch.emergency_contact_phone = input.altPhone;
  if (input.contactName !== undefined) patch.company_name = input.contactName;
  if (input.rooms !== undefined) {
    const total = roomsMonthlyTotal(input.rooms);
    if (total !== undefined) patch.monthly_rent = total;
    else if (input.monthlyRent !== undefined) patch.monthly_rent = input.monthlyRent ?? null;
  } else if (input.monthlyRent !== undefined) patch.monthly_rent = input.monthlyRent ?? null;
  if (input.roomsNeeded !== undefined) patch.rooms_needed = input.roomsNeeded ?? null;
  if (input.status !== undefined) patch.status = input.status;
  const { error } = await supabase.from("tenants").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export async function createTenantWithAccount(input: {
  type: "individual" | "company";
  name: string;
  contactName?: string;
  email: string;
  phone: string;
  altPhone?: string;
  nationalId?: string;
  tin?: string;
  companyReg?: string;
  address: string;
  buildingId?: string;
  floorId?: string;
  roomNumber?: string;
  roomNumbers?: string[];
  rooms?: TenantRoomInput[];
  monthlyRent?: number;
  roomsNeeded?: number;
  notes?: string;
  loginPassword: string;
}) {
  await createTenantWithAccountAction(input);
  await refreshDatabase();
}

export async function setTenantStatus(id: string, status: "active" | "inactive") {
  const supabase = createClient();
  const { error } = await supabase.from("tenants").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export async function deleteTenant(id: string) {
  const supabase = createClient();
  const { error } = await supabase.rpc("delete_tenant_cascade", { p_tenant_id: id });
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

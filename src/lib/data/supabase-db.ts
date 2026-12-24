import type {
  Agreement,
  AgreementLine,
  AppDocument,
  AppNotification,
  AppSettings,
  Building,
  Database,
  Expense,
  ExpenseCategory,
  Floor,
  Invoice,
  InvoiceLine,
  Payment,
  Space,
  SystemUser,
  Tenant,
} from "@/types";
import { createClient } from "@/lib/supabase/client";
import { resolveActiveOrganizationClient } from "@/lib/organizations/client";
import { readActiveOrgCookie } from "@/lib/organizations/cookie";
import { permissionsForRole, roleFromMembership } from "@/lib/users/role-mapping";

function emptySettings(): AppSettings {
  return {
    organization: {
      name: "Genzura",
      legalName: "",
      tin: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      churchName: "",
      logoUrl: "/assets/genzura-logo.png",
    },
    payments: {
      momoEnabled: true,
      airtelEnabled: true,
      bankTransferEnabled: true,
      cashEnabled: true,
      momoMerchantCode: "",
      bankName: "",
      bankAccount: "",
      bankAccountName: "",
      requireVerificationForBank: true,
    },
    ebm: {
      enabled: false,
      ebmClientId: "",
      branchId: "",
      autoAttachReference: false,
      note: "Fiscal invoices are issued externally. Genzura only stores references and attachments.",
    },
    invoices: {
      prefix: "INV",
      gracePeriodDays: 5,
      autoGenerateMonthly: false,
      footerNote: "",
    },
    penalties: {
      enabled: false,
      ratePercent: 0,
      gracePeriodDays: 0,
    },
  };
}

export function emptyDatabase(): Database {
  return {
    buildings: [],
    floors: [],
    spaces: [],
    tenants: [],
    agreements: [],
    invoices: [],
    payments: [],
    expenses: [],
    users: [],
    activities: [],
    notifications: [],
    documents: [],
    settings: emptySettings(),
  };
}

function asArray<T>(v: T[] | null | undefined): T[] {
  return Array.isArray(v) ? v : [];
}

function emptyResult() {
  return { data: [] as unknown[], error: null };
}

function normalizeExpenseCategory(value: string | null | undefined): ExpenseCategory {
  const normalized = (value ?? "").toLowerCase();
  const allowed: ExpenseCategory[] = [
    "maintenance",
    "repairs",
    "cleaning",
    "security",
    "utilities",
    "insurance",
    "other",
  ];
  return allowed.includes(normalized as ExpenseCategory) ? (normalized as ExpenseCategory) : "other";
}

export async function fetchDatabaseFromSupabase(): Promise<Database> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return emptyDatabase();
  }

  const supabase = createClient();

  // Every query below is scoped to the organization the user is currently in.
  // RLS remains the security boundary; this filter keeps workspaces from being
  // merged in the UI when a user belongs to several organizations. Middleware
  // has already validated the cookie, so use it directly and avoid two extra
  // network round trips on the critical path.
  let orgId = readActiveOrgCookie();
  if (!orgId) {
    const active = await resolveActiveOrganizationClient(supabase);
    if (!active) return emptyDatabase();
    orgId = active.organizationId;
  }

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const [
    orgRes,
    buildingsRes,
    spacesRes,
    tenantsRes,
    agreementsRes,
    invoicesRes,
    paymentsRes,
    ebmRes,
    categoriesRes,
    expensesRes,
    userRolesRes,
    notificationsRes,
    auditRes,
    settingsRes,
  ] = await Promise.all([
    supabase.from("organizations").select("*").eq("id", orgId).maybeSingle(),
    supabase.from("buildings").select("*").eq("organization_id", orgId).order("created_at", { ascending: true }),
    supabase.from("spaces").select("*").eq("organization_id", orgId).order("space_code", { ascending: true }),
    supabase.from("tenants").select("*").eq("organization_id", orgId).order("created_at", { ascending: true }),
    supabase
      .from("rental_agreements")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false }),
    supabase.from("invoices").select("*").eq("organization_id", orgId).order("issue_date", { ascending: false }),
    supabase.from("payments").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }),
    supabase.from("ebm_records").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }),
    supabase.from("expense_categories").select("*").eq("organization_id", orgId),
    supabase.from("expenses").select("*").eq("organization_id", orgId).order("expense_date", { ascending: false }),
    supabase.from("user_roles").select("*").eq("organization_id", orgId),
    supabase
      .from("notifications")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false }),
    supabase
      .from("audit_logs")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("organization_settings").select("*").eq("organization_id", orgId).maybeSingle(),
  ]);

  if (orgRes.error) console.error("[fetchDatabase] organizations:", orgRes.error.message);
  if (userRolesRes.error) console.error("[fetchDatabase] user_roles:", userRolesRes.error.message);
  if (settingsRes.error) console.error("[fetchDatabase] organization_settings:", settingsRes.error.message);
  if (auditRes.error) console.error("[fetchDatabase] audit_logs:", auditRes.error.message);

  const buildingIds = asArray<any>(buildingsRes.data).map((b) => b.id);
  const agreementIds = asArray<any>(agreementsRes.data).map((a) => a.id);
  const invoiceIds = asArray<any>(invoicesRes.data).map((i) => i.id);
  const paymentIds = asArray<any>(paymentsRes.data).map((p) => p.id);
  const userIds = asArray<any>(userRolesRes.data).map((r) => r.user_id);

  const [floorsRes, agreementSpacesRes, invoiceItemsRes, receiptsRes, profilesRes] = await Promise.all([
    buildingIds.length
      ? supabase
          .from("floors")
          .select("*")
          .in("building_id", buildingIds)
          .order("floor_number", { ascending: true })
      : emptyResult(),
    agreementIds.length
      ? supabase.from("agreement_spaces").select("*").in("agreement_id", agreementIds)
      : emptyResult(),
    invoiceIds.length
      ? supabase.from("invoice_items").select("*").in("invoice_id", invoiceIds)
      : emptyResult(),
    paymentIds.length
      ? supabase
          .from("receipts")
          .select("*")
          .in("payment_id", paymentIds)
          .order("issued_at", { ascending: false })
      : emptyResult(),
    userIds.length ? supabase.from("profiles").select("*").in("id", userIds) : emptyResult(),
  ]);

  if (profilesRes.error) console.error("[fetchDatabase] profiles:", profilesRes.error.message);

  const org = orgRes.data as any;
  const settingsBase = emptySettings();
  if (org) {
    settingsBase.organization = {
      ...settingsBase.organization,
      name: org.name ?? settingsBase.organization.name,
      legalName: org.legal_name ?? "",
      tin: org.tin ?? "",
      email: org.email ?? "",
      phone: org.phone ?? "",
      address: org.address ?? "",
      city: org.city ?? "",
      churchName: org.church_name ?? "",
      logoUrl: org.logo_url ?? settingsBase.organization.logoUrl,
    };
  }
  const s = settingsRes.data as any;
  if (s) {
    settingsBase.invoices.prefix = s.invoice_prefix ?? settingsBase.invoices.prefix;
    settingsBase.invoices.gracePeriodDays = s.grace_period_days ?? settingsBase.invoices.gracePeriodDays;
    settingsBase.invoices.autoGenerateMonthly = !!s.auto_generate_monthly;
    settingsBase.invoices.footerNote = s.invoice_footer_note ?? "";
    settingsBase.penalties.enabled = !!s.penalty_enabled;
    settingsBase.penalties.ratePercent = Number(s.penalty_rate_percent ?? 0);
    settingsBase.penalties.gracePeriodDays = s.penalty_grace_period_days ?? 0;
    settingsBase.payments.momoEnabled = s.momo_enabled ?? true;
    settingsBase.payments.airtelEnabled = s.airtel_enabled ?? true;
    settingsBase.payments.bankTransferEnabled = s.bank_transfer_enabled ?? true;
    settingsBase.payments.cashEnabled = s.cash_enabled ?? true;
    settingsBase.payments.momoMerchantCode = s.momo_merchant_code ?? "";
    settingsBase.payments.bankName = s.bank_name ?? "";
    settingsBase.payments.bankAccount = s.bank_account ?? "";
    settingsBase.payments.bankAccountName = s.bank_account_name ?? "";
    settingsBase.payments.requireVerificationForBank = s.require_verification_for_bank ?? true;
    settingsBase.ebm.enabled = !!s.ebm_enabled;
    settingsBase.ebm.ebmClientId = s.ebm_client_id ?? "";
    settingsBase.ebm.branchId = s.branch_id ?? "";
    settingsBase.ebm.autoAttachReference = !!s.auto_attach_reference;
    settingsBase.ebm.note = s.ebm_note ?? settingsBase.ebm.note;
  }

  const buildings: Building[] = asArray<any>(buildingsRes.data).map((b) => ({
    id: b.id,
    name: b.name,
    address: b.address ?? "",
    district: "",
    city: "",
    floorsCount: b.number_of_floors ?? 0,
    roomsCount: b.number_of_rooms ?? 0,
    description: b.description ?? "",
  }));

  const floors: Floor[] = asArray<any>(floorsRes.data).map((f) => ({
    id: f.id,
    buildingId: f.building_id,
    name: f.name ?? `Floor ${f.floor_number}`,
    level: f.floor_number ?? 0,
  }));

  const agreementSpaces = asArray<any>(agreementSpacesRes.data);
  const agreementsRaw = asArray<any>(agreementsRes.data);
  const spacesByAgreement = new Map<string, AgreementLine[]>();
  for (const ags of agreementSpaces) {
    const list = spacesByAgreement.get(ags.agreement_id) ?? [];
    list.push({
      spaceId: ags.space_id ?? undefined,
      label: ags.label ?? undefined,
      monthlyRent: Number(ags.monthly_rent_amount ?? 0),
    });
    spacesByAgreement.set(ags.agreement_id, list);
  }
  const spaceTenant = new Map<string, string>();
  for (const a of agreementsRaw) {
    if (["active", "expiring", "draft"].includes(a.status)) {
      for (const l of spacesByAgreement.get(a.id) ?? []) {
        if (l.spaceId) spaceTenant.set(l.spaceId, a.tenant_id);
      }
    }
  }

  const spaces: Space[] = asArray<any>(spacesRes.data).map((sp) => ({
    id: sp.id,
    code: sp.space_code ?? "",
    name: sp.name ?? "",
    buildingId: sp.building_id,
    floorId: sp.floor_id,
    category: sp.category ?? "commercial",
    status: sp.occupancy_status ?? "vacant",
    sizeSqm: Number(sp.area ?? 0),
    monthlyRent: Number(sp.default_rent_amount ?? 0),
    tenantId: spaceTenant.get(sp.id),
    description: sp.description ?? "",
    features: [],
    history: [],
  }));

  const spaceCodeById = new Map(spaces.map((space) => [space.id, space.code]));

  const tenants: Tenant[] = asArray<any>(tenantsRes.data).map((t) => ({
    id: t.id,
    type: t.tenant_type ?? "individual",
    name: t.full_name ?? t.company_name ?? "",
    contactName: t.company_name ? t.full_name : undefined,
    email: t.email ?? "",
    phone: t.phone ?? "",
    altPhone: t.emergency_contact_phone ?? undefined,
    nationalId: t.national_id ?? undefined,
    tin: t.company_tin ?? undefined,
    companyReg: undefined,
    address: t.address ?? "",
    buildingId: t.building_id ?? undefined,
    floorId: t.floor_id ?? undefined,
    roomNumber: t.room_number ?? undefined,
    roomNumbers: t.room_number
      ? String(t.room_number)
          .split(",")
          .map((value: string) => value.trim())
          .filter(Boolean)
      : undefined,
    rooms: Array.isArray(t.rooms) ? t.rooms : undefined,
    monthlyRent: t.monthly_rent != null ? Number(t.monthly_rent) : undefined,
    roomsNeeded: t.rooms_needed != null ? Number(t.rooms_needed) : undefined,
    linkedUserId: t.linked_user_id ?? undefined,
    since: (t.created_at ?? "").slice(0, 10),
    status: t.status === "inactive" ? "inactive" : "active",
    notes: undefined,
  }));

  const agreements: Agreement[] = agreementsRaw.map((a) => ({
    id: a.id,
    reference: a.agreement_number ?? a.id.slice(0, 8),
    tenantId: a.tenant_id,
    lineItems: spacesByAgreement.get(a.id) ?? [],
    startDate: a.start_date,
    endDate: a.end_date,
    monthlyCycle: "monthly",
    status: (a.status === "cancelled" ? "terminated" : a.status) as any,
    deposit: a.deposit_amount != null ? Number(a.deposit_amount) : 0,
    penaltyEnabled:
      a.penalty_enabled != null ? !!a.penalty_enabled : settingsBase.penalties.enabled,
    penaltyRate:
      a.penalty_rate_percent != null
        ? Number(a.penalty_rate_percent)
        : settingsBase.penalties.ratePercent,
    notes: a.terms ?? undefined,
    documentName: a.signed_document_path ? a.signed_document_path.split("/").pop() : undefined,
    createdAt: a.created_at,
  }));

  const invoiceItemsRaw = asArray<any>(invoiceItemsRes.data);
  const itemsByInvoice = new Map<string, InvoiceLine[]>();
  for (const it of invoiceItemsRaw) {
    const list = itemsByInvoice.get(it.invoice_id) ?? [];
    list.push({
      id: it.id,
      spaceId: it.space_id ?? "",
      description: it.description ?? "",
      amount: Number(it.total ?? it.unit_price ?? 0),
      quantity: Number(it.quantity ?? 1),
      unitPrice: Number(it.unit_price ?? it.total ?? 0),
      unit: it.space_id ? (spaceCodeById.get(it.space_id) ?? "month") : "month",
    });
    itemsByInvoice.set(it.invoice_id, list);
  }

  const ebmByInvoice = new Map<string, any[]>();
  for (const e of asArray<any>(ebmRes.data)) {
    const list = ebmByInvoice.get(e.invoice_id) ?? [];
    list.push(e);
    ebmByInvoice.set(e.invoice_id, list);
  }

  const invoices: Invoice[] = asArray<any>(invoicesRes.data).map((inv) => {
    const ebms = ebmByInvoice.get(inv.id) ?? [];
    const ebm = ebms[0];
    let status = inv.status as string;
    if (status === "issued") status = "pending";
    if (status === "partially_paid") status = "partial";
    return {
      id: inv.id,
      number: inv.invoice_number,
      tenantId: inv.tenant_id,
      agreementId: inv.agreement_id,
      issueDate: inv.issue_date,
      dueDate: inv.due_date,
      period: (inv.billing_period_start ?? "").slice(0, 7),
      lineItems: itemsByInvoice.get(inv.id) ?? [],
      amount: Number(inv.total_amount ?? 0),
      amountPaid: Number(inv.amount_paid ?? 0),
      status: status as any,
      penaltyAmount: Number(inv.penalty_amount ?? 0),
      ebmReference: ebm?.ebm_reference ?? undefined,
      ebmStatus: ebm ? (ebm.document_path ? "document_attached" : "reference_recorded") : "not_issued",
      notes: inv.notes ?? undefined,
      createdBy: inv.created_by ?? undefined,
      createdAt: inv.created_at,
    };
  });

  function mapPaymentMethod(m: string): any {
    if (m === "mtn_mobile_money") return "mtn_momo";
    if (m === "bank_transfer") return "bank_transfer";
    if (m === "airtel_money") return "airtel_money";
    if (m === "cash") return "cash";
    return "bank_transfer";
  }
  function mapPaymentStatus(status: string): "completed" | "pending" | "failed" | "reversed" {
    if (status === "successful") return "completed";
    if (status === "under_review") return "pending";
    if (status === "failed" || status === "cancelled") return "failed";
    return "pending";
  }
  function mapVerification(p: any): "verified" | "pending" | "rejected" | "not_required" {
    if (p.payment_status === "failed" || p.payment_status === "cancelled") return "rejected";
    if (p.payment_status === "successful") return "verified";
    if (p.payment_status === "pending" || p.payment_status === "under_review") return "pending";
    return "not_required";
  }

  const profiles = asArray<any>(profilesRes.data);
  const profileNameById = new Map<string, string>();
  for (const profile of profiles) {
    profileNameById.set(profile.id, profile.full_name ?? profile.email ?? "User");
  }

  const payments: Payment[] = asArray<any>(paymentsRes.data).map((p) => ({
    id: p.id,
    reference: p.transaction_reference ?? p.provider_transaction_id ?? p.id.slice(0, 8),
    invoiceId: p.invoice_id,
    tenantId: p.tenant_id,
    amount: Number(p.amount ?? 0),
    method: mapPaymentMethod(p.payment_method),
    status: mapPaymentStatus(p.payment_status),
    verification: mapVerification(p),
    date: p.payment_date ?? p.created_at,
    phone: p.phone_number ?? undefined,
    bankName: p.bank_name ?? undefined,
    proofName: p.proof_document_path
      ? String(p.proof_document_path).split("/").pop()
      : undefined,
    cashReceivedBy: p.cash_received_by ?? undefined,
    ebmReference: undefined,
    verifiedBy:
      (p.verified_by ? profileNameById.get(p.verified_by) : undefined) ?? p.verified_by ?? undefined,
    verifiedAt: p.verified_at ?? undefined,
    notes: p.notes ?? undefined,
    createdAt: p.created_at,
  }));

  const categoryNameById = new Map<string, string>();
  for (const category of asArray<any>(categoriesRes.data)) {
    categoryNameById.set(category.id, category.name);
  }

  const expenses: Expense[] = asArray<any>(expensesRes.data).map((e) => ({
    id: e.id,
    reference: e.id.slice(0, 8).toUpperCase(),
    title: e.description ?? "Expense",
    category: normalizeExpenseCategory(categoryNameById.get(e.category_id)),
    buildingId: e.building_id ?? "",
    amount: Number(e.amount ?? 0),
    date: e.expense_date,
    vendor: e.vendor ?? "",
    status: e.status === "pending" ? "pending" : "paid",
    recordedBy: e.recorded_by ?? "",
    notes: e.description ?? undefined,
    receiptName: e.receipt_document_path ? e.receipt_document_path.split("/").pop() : undefined,
  }));

  const roles = asArray<any>(userRolesRes.data);
  const rolesByUser = new Map<string, string[]>();
  for (const r of roles) {
    const list = rolesByUser.get(r.user_id) ?? [];
    list.push(r.role);
    rolesByUser.set(r.user_id, list);
  }
  const users: SystemUser[] = profiles.map((p) => {
    const rs = rolesByUser.get(p.id) ?? [];
    const role = roleFromMembership(rs, p.managed_role);
    return {
      id: p.id,
      name: p.full_name ?? p.email ?? "User",
      email: p.email ?? "",
      phone: p.phone ?? "",
      role,
      status: p.is_active === false ? "suspended" : "active",
      lastActive: p.updated_at ?? p.created_at ?? "",
      tenantId: undefined,
      permissions: permissionsForRole(role),
    } as any;
  });

  const notifications: AppNotification[] = asArray<any>(notificationsRes.data).map((n) => ({
    id: n.id,
    title: n.title ?? "",
    body: n.message ?? "",
    date: n.created_at,
    read: !!n.is_read,
    type: (n.notification_type ?? "system") as any,
    tenantId: undefined,
  }));

  const activities = asArray<any>(auditRes.data).map((a) => ({
    id: a.id,
    type: "system" as const,
    title: a.action ?? "Activity",
    description: a.reason ?? a.entity_type ?? "",
    date: a.created_at,
    actor: a.actor_user_id ?? "System",
  }));

  const documents: AppDocument[] = [
    ...asArray<any>(receiptsRes.data).map((r) => ({
      id: r.id,
      name: r.receipt_number ? `Receipt ${r.receipt_number}` : "Receipt",
      type: "payment_receipt" as const,
      relatedId: r.payment_id,
      paymentId: r.payment_id,
      date: (r.issued_at ?? "").slice(0, 10),
      fileSize: "",
      mime: "application/pdf",
    })),
    ...asArray<any>(ebmRes.data).map((e) => ({
      id: e.id,
      name: e.ebm_invoice_number ?? e.ebm_reference ?? "EBM document",
      type: "ebm_invoice" as const,
      relatedId: e.invoice_id,
      invoiceId: e.invoice_id,
      tenantId: e.tenant_id,
      date: (e.issued_at ?? e.created_at ?? "").slice(0, 10),
      fileSize: "",
      mime: "application/pdf",
    })),
  ];

  return {
    buildings,
    floors,
    spaces,
    tenants,
    agreements,
    invoices,
    payments,
    expenses,
    users,
    activities,
    notifications,
    documents,
    settings: settingsBase,
  };
}

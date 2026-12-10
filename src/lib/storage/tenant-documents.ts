"use client";

import { createClient } from "@/lib/supabase/client";
import { buildDocumentPath, getSignedDocumentUrl, uploadDocument } from "./documents";

export const TENANT_DOCUMENTS_BUCKET = "tenant-documents";

export type StoredTenantDocument = {
  name: string;
  path: string;
  size: number;
  mime: string;
  createdAt: string;
};

function tenantPrefix(organizationId: string, tenantId: string) {
  return `${organizationId}/tenants/${tenantId}`;
}

/**
 * List the private files staff and tenants have attached to one tenant. Paths
 * always start with the organization id, which is what the storage policies
 * check before returning a row.
 */
export async function listTenantDocumentFiles(
  organizationId: string,
  tenantId: string,
): Promise<StoredTenantDocument[]> {
  const supabase = createClient();
  const prefix = tenantPrefix(organizationId, tenantId);
  const { data, error } = await supabase.storage.from(TENANT_DOCUMENTS_BUCKET).list(prefix, {
    limit: 100,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) throw new Error(error.message);

  return (data ?? [])
    .filter((file) => file.name && file.id)
    .map((file) => ({
      name: file.name,
      path: `${prefix}/${file.name}`,
      size: Number(file.metadata?.size ?? 0),
      mime: String(file.metadata?.mimetype ?? "application/octet-stream"),
      createdAt: file.created_at ?? "",
    }));
}

export async function uploadTenantDocumentFile(
  organizationId: string,
  tenantId: string,
  file: File,
) {
  const path = buildDocumentPath([organizationId, "tenants", tenantId, "documents"], file.name);
  return uploadDocument({ bucket: TENANT_DOCUMENTS_BUCKET, path, file });
}

export async function downloadTenantDocumentFile(path: string) {
  const url = await getSignedDocumentUrl(TENANT_DOCUMENTS_BUCKET, path);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function formatFileSize(bytes: number) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

"use client";

import * as React from "react";
import { Download, FileUp, FolderOpen, Loader2, Search } from "lucide-react";
import { toast } from "sonner";

import { formatDate } from "@/lib/utils";
import { useDatabase, usePageReady } from "@/hooks/use-database";
import { createClient } from "@/lib/supabase/client";
import { requireActiveOrganizationId } from "@/lib/organizations/client";
import {
  downloadTenantDocumentFile,
  formatFileSize,
  listTenantDocumentFiles,
  uploadTenantDocumentFile,
  type StoredTenantDocument,
} from "@/lib/storage/tenant-documents";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState, LoadingPanel } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function AdminDocuments({ canUpload }: { canUpload: boolean }) {
  const db = useDatabase();
  const ready = usePageReady();
  const tenants = React.useMemo(
    () => [...db.tenants].sort((a, b) => a.name.localeCompare(b.name)),
    [db.tenants],
  );
  const [selectedId, setSelectedId] = React.useState("");
  const [organizationId, setOrganizationId] = React.useState("");
  const [files, setFiles] = React.useState<StoredTenantDocument[]>([]);
  const [fileSearch, setFileSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [uploading, setUploading] = React.useState(false);
  const uploadInput = React.useRef<HTMLInputElement>(null);

  const selectedTenant = tenants.find((tenant) => tenant.id === selectedId) ?? tenants[0];
  const selectedTenantId = selectedTenant?.id ?? "";

  const fileQuery = fileSearch.trim().toLowerCase();
  const visibleFiles = fileQuery
    ? files.filter((file) => file.name.toLowerCase().includes(fileQuery))
    : files;

  const loadFiles = React.useCallback(async () => {
    if (!selectedTenantId) {
      setFiles([]);
      setLoading(false);
      return;
    }
    try {
      const orgId = await requireActiveOrganizationId(createClient());
      setOrganizationId(orgId);
      setFiles(await listTenantDocumentFiles(orgId, selectedTenantId));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load tenant documents.");
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId]);

  React.useEffect(() => {
    // The state updates happen after the storage request resolves, not during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadFiles();
  }, [loadFiles]);

  const handleUpload = async (file: File | undefined) => {
    if (!file || !selectedTenantId) return;
    setUploading(true);
    try {
      const orgId = organizationId || (await requireActiveOrganizationId(createClient()));
      await uploadTenantDocumentFile(orgId, selectedTenantId, file);
      toast.success("Document uploaded", {
        description: `${file.name} is now available to the tenant and staff in this workspace.`,
      });
      await loadFiles();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload document.");
    } finally {
      setUploading(false);
      if (uploadInput.current) uploadInput.current.value = "";
    }
  };

  if (!ready) {
    return (
      <>
        <PageHeader title="Documents" description="Loading workspace documents…" />
        <LoadingPanel />
      </>
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Documents"
        description="Private tenant files stored in this organization's secure document bucket."
        badge={<Badge variant="navy">Private storage</Badge>}
      />

      {tenants.length === 0 ? (
        <div className="rounded-card bg-surface">
          <EmptyState
            icon={FolderOpen}
            title="No tenants yet"
            description="Add a tenant first, then upload agreements, bank slips and other documents for them."
          />
        </div>
      ) : (
        <SectionCard
          title="Tenant files"
          description="Choose a tenant to view or upload documents"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-auto sm:max-w-[180px]">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={fileSearch}
                  onChange={(event) => setFileSearch(event.target.value)}
                  placeholder="Search files…"
                  className="h-9 rounded-input bg-background pl-12 text-sm"
                />
              </div>
              <Select
                value={selectedTenantId}
                onValueChange={(value) => {
                  setLoading(true);
                  setSelectedId(value);
                }}
              >
                <SelectTrigger size="sm" className="h-9 w-full bg-background text-xs sm:w-[190px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {tenants.map((tenant) => (
                    <SelectItem key={tenant.id} value={tenant.id}>
                      {tenant.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {canUpload && (
                <>
                  <input
                    ref={uploadInput}
                    type="file"
                    className="hidden"
                    onChange={(event) => void handleUpload(event.target.files?.[0])}
                  />
                  <Button
                    size="sm"
                    disabled={uploading}
                    onClick={() => uploadInput.current?.click()}
                  >
                    {uploading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <FileUp className="size-3.5" />
                    )}
                    Upload
                  </Button>
                </>
              )}
            </div>
          }
        >
          {loading ? (
            <div className="flex items-center justify-center gap-2 px-5 py-12 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading files…
            </div>
          ) : files.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No files for this tenant"
              description={
                canUpload
                  ? "Upload a signed agreement, bank slip, ID copy or any other document the team should keep."
                  : "This tenant has not uploaded any files yet."
              }
            />
          ) : visibleFiles.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-muted-foreground">
              No files match this search.
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {visibleFiles.map((file) => (
                <div key={file.path} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary dark:text-foreground">
                    <FolderOpen className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {file.createdAt ? `${formatDate(file.createdAt)} · ` : ""}
                      {formatFileSize(file.size)} · {file.mime}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={async () => {
                      try {
                        await downloadTenantDocumentFile(file.path);
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "Could not open file.");
                      }
                    }}
                  >
                    <Download className="size-3.5" /> Download
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      <p className="mt-3 text-xs text-muted-foreground">
        Files are private. Downloads use short-lived signed links, and every path is scoped to this
        organization.
      </p>
    </div>
  );
}

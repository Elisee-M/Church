import { LoadingPanel } from "@/components/shared/states";

export default function TenantLoading() {
  return (
    <div className="animate-fade-in">
      <LoadingPanel />
    </div>
  );
}

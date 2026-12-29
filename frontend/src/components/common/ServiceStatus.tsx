import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { fetchHealth } from "../../services/api";
import { Button } from "./ui";

export function ServiceStatus() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
  });

  if (isPending) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-600">
        <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" aria-hidden="true" />
        Checking service…
      </p>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-center justify-between gap-3 sm:flex-row">
        <div className="flex items-center gap-2 text-sm text-red-800">
          <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" aria-hidden="true" />
          <span>The AfyaLink service cannot be reached.</span>
        </div>
        <Button type="button" onClick={() => refetch()} className="w-full sm:w-auto">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 text-sm font-medium text-teal-dark sm:justify-start"
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-teal" />
      </span>
      Service online (version {data.version})
    </p>
  );
}

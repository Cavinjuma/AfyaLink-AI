import { useQuery } from "@tanstack/react-query";
import { fetchHealth } from "../../services/api";

export function ServiceStatus() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
  });

  if (isPending) return <p role="status">Checking service…</p>;

  if (isError)
    return (
      <div role="alert">
        <p>The AfyaLink service cannot be reached.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-2 rounded-lg bg-navy px-4 py-2 text-white"
        >
          Try again
        </button>
      </div>
    );

  return (
    <p role="status" className="text-teal-dark">
      Service online (version {data.version})
    </p>
  );
}

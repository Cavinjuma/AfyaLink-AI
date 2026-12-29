import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Button,
  Card,
  Loading,
  Notice,
  SecondaryButton,
  inputClass,
} from "../../components/common/ui";
import {
  adminFetchProviders,
  adminVerifyProvider,
  errorMessage,
  type VerificationStatus,
} from "../../services/api";

export default function AdminDashboard() {
  const queries = useQueryClient();
  const [filter, setFilter] = useState<"" | VerificationStatus>("pending");

  const list = useQuery({
    queryKey: ["admin-providers", filter],
    queryFn: () => adminFetchProviders(filter || undefined),
  });

  const decide = useMutation({
    mutationFn: ({
      id,
      status,
      active,
    }: {
      id: string;
      status: "verified" | "rejected" | "suspended";
      active: boolean;
    }) => adminVerifyProvider(id, status, active),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["admin-providers"] }),
  });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">Admin verification console</h1>
          <p className="text-sm text-slate-600">
            Review provider registration details before enabling visibility and recommendations.
          </p>
        </div>
        <select
          aria-label="Filter verification status"
          className={`${inputClass} w-auto`}
          value={filter}
          onChange={(e) => setFilter(e.target.value as "" | VerificationStatus)}
        >
          <option value="pending">Pending</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
          <option value="">All statuses</option>
        </select>
      </div>

      {decide.isError && <Notice tone="error">{errorMessage(decide.error)}</Notice>}
      {list.isPending && <Loading />}
      {list.isError && <Notice tone="error">{errorMessage(list.error)}</Notice>}

      {list.isSuccess && list.data.length === 0 && (
        <Card>
          <p className="text-sm text-slate-600">No providers found for this filter.</p>
        </Card>
      )}

      {list.isSuccess &&
        list.data.map((p) => (
          <Card key={p.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-semibold text-navy">{p.full_name}</h2>
                <p className="text-sm text-slate-600">{p.professional_title}</p>
                <p className="text-xs text-slate-500">
                  Reg no.: {p.registration_number} · Status: <strong>{p.verification_status}</strong>{" "}
                  · {p.is_active ? "Active" : "Inactive"}
                  {p.is_demo ? " · DEMO" : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ id: p.id, status: "verified", active: true })}
                  className="text-xs"
                >
                  Verify &amp; activate
                </Button>
                <SecondaryButton
                  type="button"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ id: p.id, status: "rejected", active: false })}
                  className="text-xs"
                >
                  Reject
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ id: p.id, status: "suspended", active: false })}
                  className="text-xs"
                >
                  Suspend
                </SecondaryButton>
              </div>
            </div>
          </Card>
        ))}
    </>
  );
}

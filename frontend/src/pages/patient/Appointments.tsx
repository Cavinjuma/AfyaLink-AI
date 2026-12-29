import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Button,
  Card,
  Loading,
  Notice,
  SecondaryButton,
  inputClass,
} from "../../components/common/ui";
import {
  cancelAppointment,
  errorMessage,
  fetchAppointments,
  type AppointmentStatus,
} from "../../services/api";

const PAGE_SIZE = 10;

const STATUS_STYLE: Record<AppointmentStatus, string> = {
  confirmed: "bg-teal/10 text-teal-dark",
  completed: "bg-sky-100 text-sky-900",
  cancelled: "bg-slate-100 text-slate-600",
  no_show: "bg-amber-100 text-amber-900",
};

export default function Appointments() {
  const queries = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"" | AppointmentStatus>("");
  const [offset, setOffset] = useState(0);

  const list = useQuery({
    queryKey: ["appointments", statusFilter, PAGE_SIZE, offset],
    queryFn: () =>
      fetchAppointments({
        status: statusFilter || undefined,
        limit: PAGE_SIZE,
        offset,
      }),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => cancelAppointment(id),
    onSuccess: () => {
      queries.invalidateQueries({ queryKey: ["appointments"] });
      queries.invalidateQueries({ queryKey: ["provider-availability"] });
      queries.invalidateQueries({ queryKey: ["providers"] });
    },
  });

  if (list.isPending) return <Loading />;
  if (list.isError) {
    return (
      <>
        <Notice tone="error">{errorMessage(list.error)}</Notice>
        <Button onClick={() => list.refetch()}>Try again</Button>
      </>
    );
  }

  const { items, total } = list.data;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">My appointments</h1>
          <p className="text-sm text-slate-600">
            View, manage, or cancel your booked consultations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter appointments by status"
            className={`${inputClass} mt-0 w-auto`}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "" | AppointmentStatus);
              setOffset(0);
            }}
          >
            <option value="">All statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="no_show">No show</option>
          </select>
          <Link
            to="/providers"
            className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy/90"
          >
            Book new
          </Link>
        </div>
      </div>

      <Notice tone="info">
        Consultation fees shown are snapshots recorded at booking time. Online payment processing is
        not enabled in this MVP.
      </Notice>

      {cancel.isError && <Notice tone="error">{errorMessage(cancel.error)}</Notice>}
      {cancel.isSuccess && (
        <Notice tone="success">
          Appointment cancelled. The time slot has been released if still in the future.
        </Notice>
      )}

      {items.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">No appointments found.</p>
          <Link to="/providers" className="mt-3 inline-block text-sm font-medium text-teal-dark underline">
            Find a verified provider
          </Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((appt) => {
            const isFuture = appt.slot_starts_at
              ? new Date(appt.slot_starts_at).getTime() > Date.now()
              : false;
            const canCancel = appt.status === "confirmed" && isFuture;

            return (
              <Card key={appt.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-navy">
                        {appt.provider_name ?? "Healthcare provider"}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[appt.status]}`}
                      >
                        {appt.status.replace("_", " ")}
                      </span>
                    </div>
                    {appt.provider_title && (
                      <p className="text-sm text-slate-600">{appt.provider_title}</p>
                    )}
                    {appt.slot_starts_at && (
                      <p className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                        <CalendarDays size={13} aria-hidden />
                        {new Date(appt.slot_starts_at).toLocaleString()}
                        {appt.slot_ends_at
                          ? ` – ${new Date(appt.slot_ends_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                          : ""}
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="font-semibold text-navy">
                      {appt.fee_currency} {appt.fee_amount.toLocaleString()}
                    </p>
                    <p className="text-xs text-slate-500">fee snapshot</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <Link
                    to={`/providers/${appt.provider_id}`}
                    className="text-xs font-medium text-teal-dark underline"
                  >
                    View provider profile
                  </Link>
                  {canCancel && (
                    <SecondaryButton
                      type="button"
                      disabled={cancel.isPending}
                      onClick={() => cancel.mutate(appt.id)}
                      className="px-3 py-1.5 text-xs"
                    >
                      Cancel appointment
                    </SecondaryButton>
                  )}
                </div>
              </Card>
            );
          })}

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-2 text-sm">
              <SecondaryButton
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((p) => Math.max(0, p - PAGE_SIZE))}
              >
                Previous
              </SecondaryButton>
              <span className="text-slate-600">
                Showing {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
              </span>
              <SecondaryButton
                type="button"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((p) => p + PAGE_SIZE)}
              >
                Next
              </SecondaryButton>
            </div>
          )}
        </div>
      )}
    </>
  );
}

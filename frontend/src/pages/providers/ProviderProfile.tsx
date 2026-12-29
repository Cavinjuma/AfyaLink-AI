import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BadgeCheck, CalendarClock, MapPin } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Button, Card, Loading, Notice } from "../../components/common/ui";
import {
  bookAppointment,
  errorMessage,
  fetchMe,
  fetchProvider,
  fetchProviderAvailability,
} from "../../services/api";

const METHOD_LABEL: Record<string, string> = {
  video: "Video",
  audio: "Audio",
  chat: "Chat",
  in_person: "In person",
};

export default function ProviderProfile() {
  const { id } = useParams<{ id: string }>();
  const queries = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe });

  const providerQuery = useQuery({
    queryKey: ["provider", id],
    queryFn: () => fetchProvider(id!),
    enabled: Boolean(id),
  });

  const availabilityQuery = useQuery({
    queryKey: ["provider-availability", id],
    queryFn: () => fetchProviderAvailability(id!),
    enabled: Boolean(id),
  });

  const book = useMutation({
    mutationFn: (slotId: string) => bookAppointment(slotId),
    onSuccess: () => {
      queries.invalidateQueries({ queryKey: ["provider-availability", id] });
      queries.invalidateQueries({ queryKey: ["provider", id] });
      queries.invalidateQueries({ queryKey: ["appointments"] });
      queries.invalidateQueries({ queryKey: ["providers"] });
    },
  });

  if (providerQuery.isPending) return <Loading />;
  if (providerQuery.isError) {
    return (
      <>
        <Notice tone="error">{errorMessage(providerQuery.error)}</Notice>
        <Link to="/providers" className="text-sm text-teal-dark underline">
          Back to providers
        </Link>
      </>
    );
  }

  const p = providerQuery.data;
  const canBook = me.data?.role === "patient" && p.is_bookable;

  return (
    <>
      <Link
        to="/providers"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-dark underline"
      >
        <ArrowLeft size={16} aria-hidden /> Back to providers
      </Link>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-navy">{p.full_name}</h1>
              {p.verification_status === "verified" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-teal/10 px-2.5 py-0.5 text-xs font-medium text-teal-dark">
                  <BadgeCheck size={14} aria-hidden /> Verified
                </span>
              )}
              {p.is_demo && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                  DEMO · Not bookable
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600">{p.professional_title}</p>
            <p className="text-xs text-slate-500">Registration no.: {p.registration_number}</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold text-navy">
              {p.consultation_fee !== null
                ? `${p.currency} ${p.consultation_fee.toLocaleString()}`
                : "Fee not listed"}
            </p>
            <p className="text-xs text-slate-500">per consultation</p>
          </div>
        </div>

        {p.specializations.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {p.specializations.map((spec) => (
              <span
                key={spec.id}
                className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
              >
                {spec.name}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={15} aria-hidden />
            {p.location ?? "Location not listed"}
          </span>
          {p.consultation_methods.length > 0 && (
            <span>
              Methods: {p.consultation_methods.map((m) => METHOD_LABEL[m] ?? m).join(", ")}
            </span>
          )}
        </div>

        {p.biography && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h2 className="font-semibold text-navy">About</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{p.biography}</p>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 font-semibold text-navy">
            <CalendarClock size={18} aria-hidden /> Open appointment slots
          </h2>
          {!p.is_bookable && (
            <span className="text-xs text-slate-500">This provider is not currently bookable</span>
          )}
        </div>

        {book.isError && (
          <div className="mt-3">
            <Notice tone="error">{errorMessage(book.error)}</Notice>
          </div>
        )}
        {book.isSuccess && (
          <div className="mt-3">
            <Notice tone="success">
              Appointment confirmed ({book.data.fee_currency}{" "}
              {book.data.fee_amount.toLocaleString()} fee snapshot; no payment processed online).{" "}
              <Link to="/appointments" className="font-medium underline">
                View my appointments
              </Link>
            </Notice>
          </div>
        )}

        {availabilityQuery.isPending && (
          <div className="mt-3">
            <Loading />
          </div>
        )}
        {availabilityQuery.isError && (
          <div className="mt-3">
            <Notice tone="error">{errorMessage(availabilityQuery.error)}</Notice>
          </div>
        )}
        {availabilityQuery.isSuccess && availabilityQuery.data.length === 0 && (
          <p className="mt-3 text-sm text-slate-600">No upcoming open slots listed yet.</p>
        )}
        {availabilityQuery.isSuccess && availabilityQuery.data.length > 0 && (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {availabilityQuery.data.map((slot) => (
              <li
                key={slot.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800"
              >
                <div>
                  <p className="font-medium">{new Date(slot.starts_at).toLocaleDateString()}</p>
                  <p className="text-xs text-slate-600">
                    {new Date(slot.starts_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    –{" "}
                    {new Date(slot.ends_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                {canBook && (
                  <Button
                    type="button"
                    disabled={book.isPending}
                    onClick={() => book.mutate(slot.id)}
                    className="px-3 py-1.5 text-xs"
                  >
                    {book.isPending ? "Booking…" : "Book slot"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

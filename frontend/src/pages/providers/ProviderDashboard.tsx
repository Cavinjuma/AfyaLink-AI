import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useState } from "react";
import { Button, Card, Loading, Notice, inputClass } from "../../components/common/ui";
import {
  addMyAvailabilitySlot,
  createMyProviderProfile,
  errorMessage,
  fetchMyProviderProfile,
  fetchSpecializations,
  updateMyProviderProfile,
  type ConsultationMethod,
} from "../../services/api";

const METHODS: ConsultationMethod[] = ["video", "audio", "chat", "in_person"];

export default function ProviderDashboard() {
  const queries = useQueryClient();
  const profile = useQuery({
    queryKey: ["my-provider-profile"],
    queryFn: async () => {
      try {
        return await fetchMyProviderProfile();
      } catch (err) {
        if (isAxiosError(err) && err.response?.status === 404) return null;
        throw err;
      }
    },
  });
  const specs = useQuery({ queryKey: ["specializations"], queryFn: fetchSpecializations });

  const [fullName, setFullName] = useState("");
  const [title, setTitle] = useState("");
  const [regNo, setRegNo] = useState("");
  const [location, setLocation] = useState("");
  const [fee, setFee] = useState("");
  const [bio, setBio] = useState("");
  const [methods, setMethods] = useState<ConsultationMethod[]>(["video"]);
  const [selectedSpecs, setSelectedSpecs] = useState<string[]>([]);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");

  const create = useMutation({
    mutationFn: () =>
      createMyProviderProfile({
        full_name: fullName,
        professional_title: title,
        registration_number: regNo,
        location: location || null,
        consultation_fee: fee ? Number(fee) : null,
        biography: bio || null,
        consultation_methods: methods,
        specialization_ids: selectedSpecs,
      }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["my-provider-profile"] }),
  });

  const update = useMutation({
    mutationFn: () =>
      updateMyProviderProfile({
        location: location || profile.data?.location || null,
        consultation_fee: fee ? Number(fee) : profile.data?.consultation_fee ?? null,
        biography: bio || profile.data?.biography || null,
      }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["my-provider-profile"] }),
  });

  const addSlot = useMutation({
    mutationFn: () =>
      addMyAvailabilitySlot(new Date(startsAt).toISOString(), new Date(endsAt).toISOString()),
    onSuccess: () => {
      setStartsAt("");
      setEndsAt("");
      queries.invalidateQueries({ queryKey: ["my-provider-profile"] });
    },
  });

  const toggleMethod = (m: ConsultationMethod) =>
    setMethods((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));

  const toggleSpec = (id: string) =>
    setSelectedSpecs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  if (profile.isPending) return <Loading />;
  if (profile.isError) return <Notice tone="error">{errorMessage(profile.error)}</Notice>;

  const p = profile.data;

  return (
    <>
      <h1 className="text-2xl font-bold text-navy">Provider portal</h1>
      {!p ? (
        <Card>
          <h2 className="font-semibold text-navy">Submit your provider profile for verification</h2>
          <p className="mt-1 text-sm text-slate-600">
            New profiles start as <strong>pending</strong> and inactive until verified by an
            administrator.
          </p>
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <label className="block text-sm font-medium">
              Full name
              <input required className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
            <label className="block text-sm font-medium">
              Professional title
              <input required placeholder="e.g. General Practitioner" className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="block text-sm font-medium">
              Professional registration number
              <input required className={inputClass} value={regNo} onChange={(e) => setRegNo(e.target.value)} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Location
                <input className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)} />
              </label>
              <label className="block text-sm font-medium">
                Consultation fee (KES)
                <input type="number" min={0} className={inputClass} value={fee} onChange={(e) => setFee(e.target.value)} />
              </label>
            </div>
            <div className="space-y-1 text-sm">
              <p className="font-medium">Consultation methods</p>
              <div className="flex flex-wrap gap-3">
                {METHODS.map((m) => (
                  <label key={m} className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={methods.includes(m)} onChange={() => toggleMethod(m)} />
                    <span className="capitalize">{m.replace("_", " ")}</span>
                  </label>
                ))}
              </div>
            </div>
            {specs.data && specs.data.length > 0 && (
              <div className="space-y-1 text-sm">
                <p className="font-medium">Specializations</p>
                <div className="flex flex-wrap gap-2">
                  {specs.data.map((s) => (
                    <label key={s.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs">
                      <input type="checkbox" checked={selectedSpecs.includes(s.id)} onChange={() => toggleSpec(s.id)} />
                      {s.name}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <label className="block text-sm font-medium">
              Biography
              <textarea rows={3} className={inputClass} value={bio} onChange={(e) => setBio(e.target.value)} />
            </label>
            {create.isError && <Notice tone="error">{errorMessage(create.error)}</Notice>}
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Submitting…" : "Submit profile"}
            </Button>
          </form>
        </Card>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-navy">{p.full_name}</h2>
                <p className="text-sm text-slate-600">{p.professional_title}</p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase text-navy">
                {p.verification_status} · {p.is_active ? "Active" : "Inactive"}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Registration no.: {p.registration_number} · Open slots: {p.upcoming_slot_count}
            </p>
            <form
              className="mt-4 space-y-3 border-t border-slate-100 pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                update.mutate();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Update location
                  <input placeholder={p.location ?? ""} className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)} />
                </label>
                <label className="block text-sm font-medium">
                  Update fee (KES)
                  <input type="number" min={0} placeholder={p.consultation_fee?.toString() ?? ""} className={inputClass} value={fee} onChange={(e) => setFee(e.target.value)} />
                </label>
              </div>
              <label className="block text-sm font-medium">
                Update biography
                <textarea rows={2} placeholder={p.biography ?? ""} className={inputClass} value={bio} onChange={(e) => setBio(e.target.value)} />
              </label>
              {update.isError && <Notice tone="error">{errorMessage(update.error)}</Notice>}
              {update.isSuccess && <Notice tone="success">Profile updated.</Notice>}
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? "Saving…" : "Save changes"}
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="font-semibold text-navy">Add future availability slot</h2>
            <form
              className="mt-3 grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                addSlot.mutate();
              }}
            >
              <label className="block text-sm font-medium">
                Starts at
                <input required type="datetime-local" className={inputClass} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              </label>
              <label className="block text-sm font-medium">
                Ends at
                <input required type="datetime-local" className={inputClass} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
              </label>
              <div className="sm:col-span-2">
                {addSlot.isError && <Notice tone="error">{errorMessage(addSlot.error)}</Notice>}
                {addSlot.isSuccess && <Notice tone="success">Availability slot added.</Notice>}
                <Button type="submit" disabled={addSlot.isPending} className="mt-2">
                  {addSlot.isPending ? "Adding…" : "Add slot"}
                </Button>
              </div>
            </form>
          </Card>
        </>
      )}
    </>
  );
}

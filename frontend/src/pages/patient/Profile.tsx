import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { useForm } from "react-hook-form";
import {
  Button,
  Card,
  Field,
  Loading,
  Notice,
  PageHeader,
  inputClass,
} from "../../components/common/ui";
import {
  errorMessage,
  fetchProfile,
  setHealthConsent,
  updateProfile,
  type PatientProfile,
  type PatientUpdate,
} from "../../services/api";

const toForm = (p: PatientProfile) => ({
  full_name: p.full_name ?? "",
  phone: p.phone ?? "",
  county: p.county ?? "",
  date_of_birth: p.date_of_birth ?? "",
  sex: p.sex ?? "",
  medical_history: p.medical_history.join("\n"),
  allergies: p.allergies.join("\n"),
});

type Values = ReturnType<typeof toForm>;

const lines = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** Only changed fields are sent, so untouched health data is never re-submitted. */
export function changedFields(values: Values, dirty: Partial<Record<keyof Values, boolean>>) {
  const changes: Record<string, unknown> = {};
  for (const key of Object.keys(dirty) as (keyof Values)[]) {
    if (!dirty[key]) continue;
    changes[key] =
      key === "medical_history" || key === "allergies"
        ? lines(values[key])
        : values[key].trim() || null;
  }
  return changes as PatientUpdate;
}

export default function Profile() {
  const profile = useQuery({ queryKey: ["profile"], queryFn: fetchProfile });
  if (profile.isPending) return <Loading />;
  if (profile.isError) return <Notice tone="error">{errorMessage(profile.error)}</Notice>;
  return <ProfileForm profile={profile.data} />;
}

function ProfileForm({ profile }: { profile: PatientProfile }) {
  const queries = useQueryClient();
  const form = useForm<Values>({ defaultValues: toForm(profile) });
  const store = (next: PatientProfile) => {
    queries.setQueryData(["profile"], next);
    queries.invalidateQueries({ queryKey: ["me"] });
  };
  const save = useMutation({
    mutationFn: updateProfile,
    onSuccess: (next) => {
      store(next);
      form.reset(toForm(next));
    },
  });
  const consent = useMutation({ mutationFn: setHealthConsent, onSuccess: store });
  const { dirtyFields, isDirty } = form.formState;
  const locked = !profile.health_data_consent;

  return (
    <>
      <PageHeader
        title="Your profile"
        description="Manage your contact details and consent-gated health record."
      />

      <Card className="border-teal/25 bg-teal-soft/40">
        <h2 className="text-sm font-semibold text-navy">Health information consent</h2>
        <label className="mt-2.5 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-700">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 shrink-0 rounded accent-teal"
            checked={profile.health_data_consent}
            disabled={consent.isPending}
            onChange={(e) => consent.mutate(e.target.checked)}
          />
          <span>
            I agree that AfyaLink may store the health information I enter below. I can withdraw
            this at any time and clear what I saved. This is a demonstration: use made-up details.
          </span>
        </label>
        {consent.isError && (
          <div className="mt-3">
            <Notice tone="error">{errorMessage(consent.error)}</Notice>
          </div>
        )}
      </Card>

      <Card>
        <form
          onSubmit={form.handleSubmit((v) => save.mutate(changedFields(v, dirtyFields)))}
          className="space-y-6"
        >
          <div className="space-y-4">
            <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold text-navy">
              Personal details
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" maxLength={200} {...form.register("full_name")} />
              <Field label="Phone" type="tel" {...form.register("phone")} />
              <Field label="County" maxLength={200} {...form.register("county")} />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h2 className="text-sm font-semibold text-navy">Health record</h2>
              {locked && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  <Lock size={12} aria-hidden /> Consent required
                </span>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Date of birth"
                type="date"
                readOnly={locked}
                disabled={locked}
                {...form.register("date_of_birth")}
              />
              <label className="block text-sm font-medium text-navy">
                Sex
                <select className={inputClass} disabled={locked} {...form.register("sex")}>
                  <option value="">Not set</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="intersex">Intersex</option>
                  <option value="undisclosed">Prefer not to say</option>
                </select>
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-navy">
                Medical history (one item per line)
                <textarea
                  rows={3}
                  className={inputClass}
                  disabled={locked}
                  {...form.register("medical_history")}
                />
              </label>
              <label className="block text-sm font-medium text-navy">
                Allergies (one per line)
                <textarea
                  rows={3}
                  className={inputClass}
                  disabled={locked}
                  {...form.register("allergies")}
                />
              </label>
            </div>
            {locked && (
              <p className="text-xs text-slate-600">
                Tick the consent box above before adding health information.
              </p>
            )}
          </div>

          {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
          {save.isSuccess && !isDirty && <Notice tone="success">Profile saved.</Notice>}

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <Button
              type="submit"
              disabled={!isDirty || save.isPending}
              className="w-full sm:w-auto"
            >
              {save.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Button, Card, Field, Loading, Notice, inputClass } from "../../components/common/ui";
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

const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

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
      <h1 className="text-2xl font-bold">Your profile</h1>
      <Card>
        <h2 className="font-semibold">Health information consent</h2>
        <label className="mt-2 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={profile.health_data_consent}
            disabled={consent.isPending}
            onChange={(e) => consent.mutate(e.target.checked)}
          />
          I agree that AfyaLink may store the health information I enter below. I can withdraw
          this at any time and clear what I saved. This is a demonstration: use made-up details.
        </label>
        {consent.isError && <Notice tone="error">{errorMessage(consent.error)}</Notice>}
      </Card>
      <Card>
        <form
          onSubmit={form.handleSubmit((v) => save.mutate(changedFields(v, dirtyFields)))}
          className="space-y-4"
        >
          <Field label="Full name" maxLength={200} {...form.register("full_name")} />
          <Field label="Phone" type="tel" {...form.register("phone")} />
          <Field label="County" maxLength={200} {...form.register("county")} />
          <Field label="Date of birth" type="date" readOnly={locked} disabled={locked} {...form.register("date_of_birth")} />
          <label className="block text-sm font-medium">
            Sex
            <select className={inputClass} disabled={locked} {...form.register("sex")}>
              <option value="">Not set</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="intersex">Intersex</option>
              <option value="undisclosed">Prefer not to say</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            Medical history (one item per line)
            <textarea rows={3} className={inputClass} disabled={locked} {...form.register("medical_history")} />
          </label>
          <label className="block text-sm font-medium">
            Allergies (one per line)
            <textarea rows={3} className={inputClass} disabled={locked} {...form.register("allergies")} />
          </label>
          {locked && (
            <p className="text-sm">Tick the consent box above before adding health information.</p>
          )}
          {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
          {save.isSuccess && !isDirty && <Notice tone="success">Profile saved.</Notice>}
          <Button type="submit" disabled={!isDirty || save.isPending}>
            {save.isPending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </Card>
    </>
  );
}

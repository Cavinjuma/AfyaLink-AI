import { useMutation, useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import {
  Button,
  Card,
  Loading,
  Notice,
  SecondaryButton,
  inputClass,
} from "../../components/common/ui";
import { ProviderCard } from "../../components/providers/ProviderCard";
import {
  errorMessage,
  fetchProviders,
  fetchSpecializations,
  recommendProviders,
  type ConsultationMethod,
} from "../../services/api";

const PAGE_SIZE = 10;

export default function ProviderDirectory() {
  const [search, setSearch] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [location, setLocation] = useState("");
  const [maxFee, setMaxFee] = useState("");
  const [method, setMethod] = useState<"" | ConsultationMethod>("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState<"name" | "fee_asc" | "fee_desc">("name");
  const [offset, setOffset] = useState(0);
  const [mode, setMode] = useState<"directory" | "recommended">("directory");

  const specs = useQuery({ queryKey: ["specializations"], queryFn: fetchSpecializations });

  const directory = useQuery({
    queryKey: [
      "providers",
      search,
      specialization,
      location,
      maxFee,
      method,
      availableOnly,
      sort,
      offset,
    ],
    queryFn: () =>
      fetchProviders({
        search: search || undefined,
        specialization: specialization || undefined,
        location: location || undefined,
        max_fee: maxFee ? Number(maxFee) : undefined,
        method: method || undefined,
        available_only: availableOnly,
        sort,
        limit: PAGE_SIZE,
        offset,
      }),
    enabled: mode === "directory",
  });

  const rec = useMutation({
    mutationFn: () =>
      recommendProviders({
        specializations: specialization ? [specialization] : [],
        location: location || undefined,
        max_fee: maxFee ? Number(maxFee) : undefined,
        preferred_method: method || undefined,
        available_only: availableOnly,
        sort: sort === "fee_asc" || sort === "fee_desc" ? sort : "score",
        limit: 10,
      }),
  });

  const clearFilters = () => {
    setSearch("");
    setSpecialization("");
    setLocation("");
    setMaxFee("");
    setMethod("");
    setAvailableOnly(false);
    setSort("name");
    setOffset(0);
    setMode("directory");
  };

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold text-navy">Healthcare providers</h1>
        <p className="text-sm text-slate-600">
          Browse verified and active healthcare professionals. Fictional demonstration profiles are
          excluded by default and never bookable.
        </p>
      </div>

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-sm font-medium text-slate-800">
            Search
            <input
              type="search"
              placeholder="Name, title, or keyword"
              className={inputClass}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setOffset(0);
              }}
            />
          </label>

          <label className="block text-sm font-medium text-slate-800">
            Specialization
            <select
              className={inputClass}
              value={specialization}
              onChange={(e) => {
                setSpecialization(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">Any specialization</option>
              {(specs.data ?? []).map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-medium text-slate-800">
            Location
            <input
              type="text"
              placeholder="e.g. Nairobi, Kisumu"
              className={inputClass}
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setOffset(0);
              }}
            />
          </label>

          <label className="block text-sm font-medium text-slate-800">
            Max fee (KES)
            <input
              type="number"
              min={0}
              placeholder="Any budget"
              className={inputClass}
              value={maxFee}
              onChange={(e) => {
                setMaxFee(e.target.value);
                setOffset(0);
              }}
            />
          </label>

          <label className="block text-sm font-medium text-slate-800">
            Consultation method
            <select
              className={inputClass}
              value={method}
              onChange={(e) => {
                setMethod(e.target.value as "" | ConsultationMethod);
                setOffset(0);
              }}
            >
              <option value="">Any method</option>
              <option value="video">Video</option>
              <option value="audio">Audio</option>
              <option value="chat">Chat</option>
              <option value="in_person">In person</option>
            </select>
          </label>

          <label className="block text-sm font-medium text-slate-800">
            Sort by
            <select
              className={inputClass}
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as "name" | "fee_asc" | "fee_desc");
                setOffset(0);
              }}
            >
              <option value="name">Name (A–Z)</option>
              <option value="fee_asc">Fee: lowest first</option>
              <option value="fee_desc">Fee: highest first</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setAvailableOnly(e.target.checked);
                setOffset(0);
              }}
            />
            Only providers with open slots
          </label>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                setMode("recommended");
                rec.mutate();
              }}
              className="inline-flex items-center gap-1.5 text-sm"
            >
              <Sparkles size={15} aria-hidden /> Rank recommendations
            </Button>
            {mode === "recommended" && (
              <SecondaryButton type="button" onClick={() => setMode("directory")} className="text-sm">
                Back to directory
              </SecondaryButton>
            )}
            <SecondaryButton type="button" onClick={clearFilters} className="text-sm">
              Clear
            </SecondaryButton>
          </div>
        </div>
      </Card>

      {mode === "recommended" ? (
        <div className="space-y-3">
          {rec.isPending && <Loading />}
          {rec.isError && <Notice tone="error">{errorMessage(rec.error)}</Notice>}
          {rec.isSuccess && (
            <>
              <Notice tone="info">
                <p>{rec.data.disclaimer}</p>
                <p className="mt-1 text-xs">
                  Weights: Specialization {Math.round(rec.data.weights_used.specialization * 100)}%
                  · Availability {Math.round(rec.data.weights_used.availability * 100)}% ·
                  Affordability {Math.round(rec.data.weights_used.affordability * 100)}% · Location{" "}
                  {Math.round(rec.data.weights_used.location * 100)}%
                </p>
              </Notice>
              {rec.data.items.length === 0 ? (
                <Card>
                  <p className="text-sm text-slate-600">
                    No verified, active providers match your recommendation filters right now.
                  </p>
                </Card>
              ) : (
                rec.data.items.map((item) => (
                  <ProviderCard
                    key={item.provider.id}
                    provider={item.provider}
                    recommendation={item}
                  />
                ))
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {directory.isPending && <Loading />}
          {directory.isError && (
            <>
              <Notice tone="error">{errorMessage(directory.error)}</Notice>
              <Button onClick={() => directory.refetch()}>Try again</Button>
            </>
          )}
          {directory.isSuccess && (
            <>
              <p className="text-xs text-slate-600">
                {directory.data.total} verified{" "}
                {directory.data.total === 1 ? "provider" : "providers"} found.
              </p>
              {directory.data.items.length === 0 ? (
                <Card>
                  <p className="text-sm text-slate-600">
                    No verified, active providers match these filters yet.
                  </p>
                </Card>
              ) : (
                directory.data.items.map((provider) => (
                  <ProviderCard key={provider.id} provider={provider} />
                ))
              )}
              {directory.data.total > PAGE_SIZE && (
                <div className="flex items-center justify-between pt-2 text-sm">
                  <SecondaryButton
                    type="button"
                    disabled={offset === 0}
                    onClick={() => setOffset((p) => Math.max(0, p - PAGE_SIZE))}
                  >
                    Previous
                  </SecondaryButton>
                  <span className="text-slate-600">
                    Showing {offset + 1}–{Math.min(offset + PAGE_SIZE, directory.data.total)} of{" "}
                    {directory.data.total}
                  </span>
                  <SecondaryButton
                    type="button"
                    disabled={offset + PAGE_SIZE >= directory.data.total}
                    onClick={() => setOffset((p) => p + PAGE_SIZE)}
                  >
                    Next
                  </SecondaryButton>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}

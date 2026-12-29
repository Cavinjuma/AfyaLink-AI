import axios, { isAxiosError } from "axios";
import { z } from "zod";
import { supabase } from "../lib/supabase";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1",
  timeout: 10_000,
});

api.interceptors.request.use(async (config) => {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  // The server rejected the session: sign out locally so the sign-in screen appears.
  if (isAxiosError(error) && error.response?.status === 401) {
    await supabase?.auth.signOut({ scope: "local" });
  }
  return Promise.reject(error);
});

export function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    return error.response?.data?.error?.message ?? "The AfyaLink service cannot be reached.";
  }
  return "Something went wrong. Please try again.";
}

const healthSchema = z.object({
  status: z.literal("ok"),
  service: z.string(),
  version: z.string(),
});

export async function fetchHealth() {
  const { data } = await api.get("/health");
  return healthSchema.parse(data);
}

const meSchema = z.object({
  id: z.string(),
  role: z.enum(["patient", "provider", "admin"]),
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
});

const profileSchema = meSchema.extend({
  date_of_birth: z.string().nullable(),
  sex: z.enum(["female", "male", "intersex", "undisclosed"]).nullable(),
  county: z.string().nullable(),
  medical_history: z.array(z.string()),
  allergies: z.array(z.string()),
  health_data_consent: z.boolean(),
});

export type Me = z.infer<typeof meSchema>;
export type PatientProfile = z.infer<typeof profileSchema>;
export type PatientUpdate = Partial<
  Omit<PatientProfile, "id" | "role" | "health_data_consent">
>;

export const fetchMe = async () => meSchema.parse((await api.get("/auth/me")).data);
export const fetchProfile = async () =>
  profileSchema.parse((await api.get("/patients/me")).data);
export const updateProfile = async (changes: PatientUpdate) =>
  profileSchema.parse((await api.patch("/patients/me", changes)).data);
export const setHealthConsent = async (granted: boolean) =>
  profileSchema.parse((await api.post("/patients/me/consents", { granted })).data);

import axios, { isAxiosError } from "axios";
import { z } from "zod";
import { supabase } from "../lib/supabase";

const AI_REQUEST_TIMEOUT_MS = 35_000;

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

export function failedSessionId(error: unknown): string | null {
  if (!isAxiosError(error)) return null;
  const value = error.response?.headers?.["x-assessment-session-id"];
  return typeof value === "string" && value.length > 0 ? value : null;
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

const safetyLevelSchema = z.enum(["routine", "needs_review", "urgent", "emergency"]);
export type SafetyLevel = z.infer<typeof safetyLevelSchema>;

const safetyRuleMatchSchema = z.object({
  rule_id: z.string(),
  level: safetyLevelSchema,
  label: z.string(),
});

const assessmentMessageSchema = z.object({
  id: z.string(),
  sender: z.enum(["patient", "assistant", "system"]),
  content: z.string(),
  created_at: z.string(),
});

const assessmentResultSchema = z.object({
  symptoms: z.array(z.string()),
  associated_symptoms: z.array(z.string()).default([]),
  duration: z.string().nullable(),
  severity: z.number().nullable(),
  patient_context: z.array(z.string()).default([]),
  missing_information: z.array(z.string()).default([]),
  red_flags: z.array(z.string()),
  follow_up_question: z.string().nullable().default(null),
  follow_up_questions: z.array(z.string()),
  assessment_completeness: z.enum(["incomplete", "sufficient"]).default("incomplete"),
  preliminary_guidance: z.string(),
  safety_level: safetyLevelSchema,
  triggered_rules: z.array(safetyRuleMatchSchema).default([]),
  escalation_instructions: z.string().default(""),
  safety_rule_version: z.string().default("afyalink-safety-v2"),
  clinical_review_status: z.literal("unreviewed").default("unreviewed"),
  model_name: z.string().nullable().default(null),
  prompt_version: z.string().nullable().default(null),
});

export const assessmentSessionSchema = z.object({
  id: z.string(),
  status: z.enum(["active", "completed", "escalated"]),
  created_at: z.string(),
  completed_at: z.string().nullable(),
  messages: z.array(assessmentMessageSchema),
  result: assessmentResultSchema.nullable(),
});

const assessmentSessionSummarySchema = z.object({
  id: z.string(),
  status: z.enum(["active", "completed", "escalated"]),
  created_at: z.string(),
  completed_at: z.string().nullable(),
  safety_level: safetyLevelSchema.nullable(),
  symptoms: z.array(z.string()),
  message_count: z.number(),
});

const assessmentHistorySchema = z.object({
  items: z.array(assessmentSessionSummarySchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
});

const assessmentSummaryResponseSchema = z.object({
  session_id: z.string(),
  status: z.enum(["active", "completed", "escalated"]),
  created_at: z.string(),
  completed_at: z.string().nullable(),
  message_count: z.number(),
  result: assessmentResultSchema.nullable(),
  disclaimer: z.string(),
});

export type AssessmentResult = z.infer<typeof assessmentResultSchema>;
export type AssessmentSession = z.infer<typeof assessmentSessionSchema>;
export type AssessmentSessionSummary = z.infer<typeof assessmentSessionSummarySchema>;
export type AssessmentHistory = z.infer<typeof assessmentHistorySchema>;
export type AssessmentSummary = z.infer<typeof assessmentSummaryResponseSchema>;

export const fetchAiConsent = async () =>
  z.object({ granted: z.boolean() }).parse((await api.get("/patients/me/ai-consents")).data);

export const setAiConsent = async (granted: boolean) =>
  z.object({ granted: z.boolean() }).parse(
    (await api.post("/patients/me/ai-consents", { granted })).data,
  );

export const fetchAssessments = async (limit = 20, offset = 0) =>
  assessmentHistorySchema.parse(
    (await api.get("/patients/me/assessments", { params: { limit, offset } })).data,
  );

export const fetchAssessment = async (sessionId: string) =>
  assessmentSessionSchema.parse((await api.get(`/assessments/${sessionId}`)).data);

export const startAssessment = async (message: string) =>
  assessmentSessionSchema.parse(
    (await api.post("/assessments", { message }, { timeout: AI_REQUEST_TIMEOUT_MS })).data,
  );

export const continueAssessment = async (sessionId: string, message: string) =>
  assessmentSessionSchema.parse(
    (
      await api.post(
        `/assessments/${sessionId}/messages`,
        { message },
        { timeout: AI_REQUEST_TIMEOUT_MS },
      )
    ).data,
  );

export const retryAssessment = async (sessionId: string) =>
  assessmentSessionSchema.parse(
    (await api.post(`/assessments/${sessionId}/retry`, undefined, { timeout: AI_REQUEST_TIMEOUT_MS }))
      .data,
  );

export const completeAssessment = async (sessionId: string) =>
  assessmentSessionSchema.parse((await api.post(`/assessments/${sessionId}/complete`)).data);

export const fetchAssessmentSummary = async (sessionId: string) =>
  assessmentSummaryResponseSchema.parse((await api.get(`/assessments/${sessionId}/summary`)).data);

const consultationMethodSchema = z.enum(["video", "audio", "chat", "in_person"]);
const verificationStatusSchema = z.enum(["pending", "verified", "rejected", "suspended"]);

const specializationSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const availabilitySlotSchema = z.object({
  id: z.string(),
  provider_id: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
});

const providerSummarySchema = z.object({
  id: z.string(),
  full_name: z.string(),
  professional_title: z.string(),
  verification_status: verificationStatusSchema,
  is_active: z.boolean(),
  is_demo: z.boolean(),
  is_bookable: z.boolean(),
  consultation_fee: z.union([z.number(), z.string()]).nullable().transform((v) => (v === null ? null : Number(v))),
  currency: z.string(),
  consultation_methods: z.array(consultationMethodSchema),
  location: z.string().nullable(),
  specializations: z.array(specializationSchema),
  upcoming_slot_count: z.number(),
});

const providerDetailSchema = providerSummarySchema.extend({
  user_id: z.string(),
  registration_number: z.string(),
  verified_at: z.string().nullable(),
  biography: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

const providerListSchema = z.object({
  items: z.array(providerSummarySchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
});

const recommendationFactorSchema = z.object({
  factor: z.enum(["specialization", "availability", "affordability", "location"]),
  status: z.enum(["scored", "missing"]),
  score: z.number().nullable(),
  base_weight: z.number(),
  effective_weight: z.number(),
  explanation: z.string(),
});

const recommendedProviderSchema = z.object({
  provider: providerSummarySchema,
  score: z.number().nullable(),
  score_percent: z.number().nullable(),
  factors: z.array(recommendationFactorSchema),
  missing_fields: z.array(z.string()),
});

const recommendationResponseSchema = z.object({
  items: z.array(recommendedProviderSchema),
  total_eligible: z.number(),
  weights_used: z.object({
    specialization: z.number(),
    availability: z.number(),
    affordability: z.number(),
    location: z.number(),
  }),
  disclaimer: z.string(),
});

export type ConsultationMethod = z.infer<typeof consultationMethodSchema>;
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;
export type Specialization = z.infer<typeof specializationSchema>;
export type AvailabilitySlot = z.infer<typeof availabilitySlotSchema>;
export type ProviderSummary = z.infer<typeof providerSummarySchema>;
export type ProviderDetail = z.infer<typeof providerDetailSchema>;
export type ProviderList = z.infer<typeof providerListSchema>;
export type RecommendedProvider = z.infer<typeof recommendedProviderSchema>;
export type RecommendationResponse = z.infer<typeof recommendationResponseSchema>;

export interface ProviderQueryParams {
  search?: string;
  specialization?: string;
  location?: string;
  min_fee?: number;
  max_fee?: number;
  method?: ConsultationMethod;
  available_only?: boolean;
  include_demo?: boolean;
  sort?: "name" | "fee_asc" | "fee_desc";
  limit?: number;
  offset?: number;
}

export interface ProviderRecommendationPayload {
  specializations?: string[];
  location?: string;
  max_fee?: number;
  preferred_method?: ConsultationMethod;
  available_only?: boolean;
  sort?: "score" | "fee_asc" | "fee_desc";
  limit?: number;
  include_demo?: boolean;
}

export const fetchSpecializations = async () =>
  z.array(specializationSchema).parse((await api.get("/providers/specializations")).data);

export const fetchProviders = async (params: ProviderQueryParams = {}) =>
  providerListSchema.parse((await api.get("/providers", { params })).data);

export const fetchProvider = async (providerId: string) =>
  providerDetailSchema.parse((await api.get(`/providers/${providerId}`)).data);

export const fetchProviderAvailability = async (providerId: string) =>
  z.array(availabilitySlotSchema).parse((await api.get(`/providers/${providerId}/availability`)).data);

export const recommendProviders = async (payload: ProviderRecommendationPayload) =>
  recommendationResponseSchema.parse((await api.post("/recommendations/providers", payload)).data);

export const fetchMyProviderProfile = async () =>
  providerDetailSchema.parse((await api.get("/providers/me")).data);

export const createMyProviderProfile = async (payload: Record<string, unknown>) =>
  providerDetailSchema.parse((await api.post("/providers/me", payload)).data);

export const updateMyProviderProfile = async (payload: Record<string, unknown>) =>
  providerDetailSchema.parse((await api.patch("/providers/me", payload)).data);

export const addMyAvailabilitySlot = async (starts_at: string, ends_at: string) =>
  availabilitySlotSchema.parse((await api.post("/providers/me/availability", { starts_at, ends_at })).data);

export const adminFetchProviders = async (verification_status?: VerificationStatus) =>
  z.array(providerDetailSchema).parse(
    (
      await api.get("/admin/providers", {
        params: verification_status ? { verification_status } : undefined,
      })
    ).data,
  );

export const adminVerifyProvider = async (
  providerId: string,
  verification_status: "verified" | "rejected" | "suspended",
  is_active: boolean,
) =>
  providerDetailSchema.parse(
    (
      await api.patch(`/admin/providers/${providerId}/verification`, {
        verification_status,
        is_active,
      })
    ).data,
  );

const appointmentStatusSchema = z.enum(["confirmed", "cancelled", "completed", "no_show"]);

const appointmentSchema = z.object({
  id: z.string(),
  patient_id: z.string(),
  provider_id: z.string(),
  slot_id: z.string(),
  status: appointmentStatusSchema,
  fee_amount: z.union([z.number(), z.string()]).transform((v) => Number(v)),
  fee_currency: z.string(),
  created_at: z.string(),
  cancelled_at: z.string().nullable(),
  provider_name: z.string().nullable().default(null),
  provider_title: z.string().nullable().default(null),
  slot_starts_at: z.string().nullable().default(null),
  slot_ends_at: z.string().nullable().default(null),
});

const appointmentListSchema = z.object({
  items: z.array(appointmentSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
});

export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;
export type Appointment = z.infer<typeof appointmentSchema>;
export type AppointmentList = z.infer<typeof appointmentListSchema>;

export const fetchAppointments = async (
  params: { status?: AppointmentStatus; limit?: number; offset?: number } = {},
) => appointmentListSchema.parse((await api.get("/appointments", { params })).data);

export const fetchAppointment = async (appointmentId: string) =>
  appointmentSchema.parse((await api.get(`/appointments/${appointmentId}`)).data);

export const bookAppointment = async (slot_id: string) =>
  appointmentSchema.parse((await api.post("/appointments", { slot_id })).data);

export const cancelAppointment = async (appointmentId: string) =>
  appointmentSchema.parse((await api.patch(`/appointments/${appointmentId}/cancel`)).data);

export const updateAppointmentStatus = async (
  appointmentId: string,
  status: "completed" | "no_show",
) =>
  appointmentSchema.parse(
    (await api.patch(`/appointments/${appointmentId}/status`, { status })).data,
  );

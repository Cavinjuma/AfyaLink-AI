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

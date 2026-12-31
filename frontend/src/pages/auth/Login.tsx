import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation } from "react-router-dom";
import { z } from "zod";
import { Button, Field, Notice } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { AuthShell } from "./AuthShell";

type LoginProps = {
  modal?: boolean;
  onClose?: () => void;
  onSwitch?: () => void;
};

const schema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export default function Login({ modal = false, onClose, onSwitch }: LoginProps) {
  const { client, session } = useAuth();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/dashboard";
  const [failure, setFailure] = useState("");
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const { errors, isSubmitting } = form.formState;

  if (session) return <Navigate to={from} replace />;

  const submit = form.handleSubmit(async (values) => {
    setFailure("");
    const { error } = await client!.auth.signInWithPassword(values);
    if (error) setFailure(error.message);
  });

  return (
    <AuthShell title="Sign in" modal={modal} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
        <Field label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...form.register("password")} />
        {failure && <Notice tone="error">{failure}</Notice>}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Signing in…" : "Sign in"}
        </Button>
        <p className="flex flex-wrap justify-center gap-x-2 gap-y-1 text-center text-sm text-slate-600">
          <Link className="font-medium text-teal-dark hover:underline" to="/forgot-password">Forgot password?</Link>
          <span aria-hidden="true">·</span>
          {onSwitch ? (
            <button type="button" className="font-medium text-teal-dark hover:underline" onClick={onSwitch}>
              Create account
            </button>
          ) : (
            <Link className="font-medium text-teal-dark hover:underline" to="/register">Create account</Link>
          )}
        </p>
      </form>
    </AuthShell>
  );
}

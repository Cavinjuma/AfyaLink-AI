import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate } from "react-router-dom";
import { z } from "zod";
import { Button, Field, Notice } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { AuthShell } from "./AuthShell";

type RegisterProps = {
  modal?: boolean;
  onClose?: () => void;
  onSwitch?: () => void;
};

const schema = z.object({
  full_name: z.string().trim().min(1, "Enter your name").max(200),
  email: z.email("Enter a valid email address"),
  password: z.string().min(10, "Use at least 10 characters"),
});

export default function Register({ modal = false, onClose, onSwitch }: RegisterProps) {
  const { client, session } = useAuth();
  const [failure, setFailure] = useState("");
  const [sent, setSent] = useState(false);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const { errors, isSubmitting } = form.formState;

  if (session) return <Navigate to="/dashboard" replace />;

  const submit = form.handleSubmit(async ({ full_name, email, password }) => {
    setFailure("");
    const { data, error } = await client!.auth.signUp({
      email,
      password,
      options: { data: { full_name }, emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) setFailure(error.message);
    else if (!data.session) setSent(true);
  });

  return (
    <AuthShell title="Create account" modal={modal} onClose={onClose}>
      {sent ? (
        <Notice tone="success">
          Check your email for a confirmation link. If you already have an account, sign in
          instead.
        </Notice>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Full name" autoComplete="name" error={errors.full_name?.message} {...form.register("full_name")} />
          <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
          <Field label="Password" type="password" autoComplete="new-password" error={errors.password?.message} {...form.register("password")} />
          {failure && <Notice tone="error">{failure}</Notice>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create account"}
          </Button>
          <p className="text-center text-sm text-slate-600">
            {onSwitch ? (
              <button type="button" className="font-medium text-teal-dark hover:underline" onClick={onSwitch}>
                I already have an account
              </button>
            ) : (
              <Link className="font-medium text-teal-dark hover:underline" to="/login">I already have an account</Link>
            )}
          </p>
        </form>
      )}
    </AuthShell>
  );
}

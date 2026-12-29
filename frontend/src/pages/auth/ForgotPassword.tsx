import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { Button, Field, Notice } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { AuthShell } from "./AuthShell";

const schema = z.object({ email: z.email("Enter a valid email address") });

export default function ForgotPassword() {
  const { client } = useAuth();
  const [failure, setFailure] = useState("");
  const [sent, setSent] = useState(false);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ email }) => {
    setFailure("");
    const { error } = await client!.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) setFailure(error.message);
    else setSent(true);
  });

  return (
    <AuthShell title="Reset password">
      {sent ? (
        <Notice tone="success">If that account exists, a reset link is on its way.</Notice>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
          {failure && <Notice tone="error">{failure}</Notice>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>Send reset link</Button>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        <Link className="font-medium text-teal-dark hover:underline" to="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

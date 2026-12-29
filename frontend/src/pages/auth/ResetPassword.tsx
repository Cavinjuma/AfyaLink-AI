import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { Button, Field, Loading, Notice } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { AuthShell } from "./AuthShell";

const schema = z
  .object({ password: z.string().min(10, "Use at least 10 characters"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords differ" });

/** Reached from the emailed link, which signs the user in temporarily. */
export default function ResetPassword() {
  const { client, session, loading } = useAuth();
  const [failure, setFailure] = useState("");
  const [done, setDone] = useState(false);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ password }) => {
    setFailure("");
    const { error } = await client!.auth.updateUser({ password });
    if (error) setFailure(error.message);
    else setDone(true);
  });

  return (
    <AuthShell title="Choose a new password">
      {loading ? (
        <Loading />
      ) : done ? (
        <>
          <Notice tone="success">Your password has been changed.</Notice>
          <Link className="mt-4 block underline" to="/dashboard">Open dashboard</Link>
        </>
      ) : !session ? (
        <>
          <Notice tone="error">This reset link is invalid or has expired.</Notice>
          <Link className="mt-4 block underline" to="/forgot-password">Request a new link</Link>
        </>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="New password" type="password" autoComplete="new-password" error={errors.password?.message} {...form.register("password")} />
          <Field label="Confirm password" type="password" autoComplete="new-password" error={errors.confirm?.message} {...form.register("confirm")} />
          {failure && <Notice tone="error">{failure}</Notice>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>Change password</Button>
        </form>
      )}
    </AuthShell>
  );
}

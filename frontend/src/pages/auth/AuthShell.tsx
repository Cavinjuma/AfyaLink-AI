import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card, Notice } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  const { client } = useAuth();
  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <Link to="/" className="font-bold">
        AfyaLink AI
      </Link>
      <h1 className="my-4 text-2xl font-bold">{title}</h1>
      <Card>
        {client ? (
          children
        ) : (
          <Notice tone="error">
            Sign-in is not configured. Set the Supabase variables in the frontend .env file.
          </Notice>
        )}
      </Card>
    </main>
  );
}

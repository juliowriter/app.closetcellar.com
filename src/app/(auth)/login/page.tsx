import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { LoginForm } from "./form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSession()) redirect("/projects");
  const { next } = await searchParams;
  return <LoginForm next={next} />;
}

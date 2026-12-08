import { redirect } from "next/navigation";
import { getCurrentSession } from "@/server/auth/session";

export default async function Home() {
  const s = await getCurrentSession();
  if (!s) redirect("/login");
  redirect(s.user.role === "ADMIN" ? "/admin" : "/dashboard");
}

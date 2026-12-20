import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default function Home() {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center text-ink-soft">…</div>}>
      <Entry />
    </Suspense>
  );
}

async function Entry(): Promise<React.ReactNode> {
  const session = await getSession();
  return redirect(session ? "/pos" : "/login");
}

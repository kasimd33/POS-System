import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { EntryScreen } from "@/components/EntryScreen";

export default function Home() {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center text-ink-soft">…</div>}>
      <Entry />
    </Suspense>
  );
}

async function Entry(): Promise<React.ReactNode> {
  const session = await getSession();
  if (!session) return redirect("/login");
  return <EntryScreen user={{ name: session.name, role: session.role }} />;
}

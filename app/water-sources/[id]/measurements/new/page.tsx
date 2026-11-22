export const instant = false;

import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/requireRole";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function WaterSourcesNewMeasurementRootRedirect({
  params,
}: PageProps) {
  const user = await requireActiveUser();
  if (user.role === "driver") {
    redirect("/driver");
  }
  const { id } = await params;
  redirect(`/${user.role}/water-sources/${id}/measurements/new`);
}

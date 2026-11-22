export const instant = false;

import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/requireRole";

export default async function WaterSourcesNewRootRedirect() {
  const user = await requireActiveUser();
  if (user.role === "driver") {
    redirect("/driver");
  }
  redirect(`/${user.role}/water-sources/new`);
}

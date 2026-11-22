export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CreateReportForm } from "@/components/reports/CreateReportForm";

export default async function OfficerCreateReportPage() {
  const user = await requireRole("officer");

  return (
    <CreateReportForm
      role="officer"
      currentCityId={user.city_id}
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}

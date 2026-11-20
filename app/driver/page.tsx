export const instant = false;

// Placeholder – dashboard driver belum diimplementasikan.
import { requireRole } from "@/lib/auth/requireRole";

export default async function DriverPage() {
  const user = await requireRole("driver");

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-2">
        <p className="text-gray-700 font-medium">Dashboard Driver</p>
        <p className="text-sm text-gray-500">
          Selamat datang, {user.full_name ?? user.email}
        </p>
        <p className="text-xs text-gray-400">Coming Soon</p>
      </div>
    </div>
  );
}

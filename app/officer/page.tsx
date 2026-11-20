export const instant = false;

// Placeholder – dashboard petugas belum diimplementasikan.
import { requireRole } from "@/lib/auth/requireRole";

export default async function OfficerPage() {
  const user = await requireRole("officer");

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-2">
        <p className="text-gray-700 font-medium">Dashboard Petugas</p>
        <p className="text-sm text-gray-500">
          Selamat datang, {user.full_name ?? user.email}
        </p>
        <p className="text-xs text-gray-400">Coming Soon</p>
      </div>
    </div>
  );
}

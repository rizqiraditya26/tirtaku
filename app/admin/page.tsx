export const instant = false;

// Placeholder – dashboard admin belum diimplementasikan.
import { requireRole } from "@/lib/auth/requireRole";

export default async function AdminPage() {
  const user = await requireRole("admin");

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-2">
        <p className="text-gray-700 font-medium">Dashboard Admin</p>
        <p className="text-sm text-gray-500">
          Selamat datang, {user.full_name ?? user.email}
        </p>
        <p className="text-xs text-gray-400">Coming Soon</p>
      </div>
    </div>
  );
}

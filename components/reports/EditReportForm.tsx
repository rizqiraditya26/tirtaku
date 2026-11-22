"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";

interface EditReportFormProps {
  id: string;
  role: "superadmin" | "admin" | "officer";
}

export function EditReportForm({ id, role }: EditReportFormProps) {
  const router = useRouter();
  const basePath = role === "superadmin" ? "/superadmin" : role === "officer" ? "/officer" : "/admin";

  useEffect(() => {
    // Mode pengujian: laporan hanya bisa dilihat dan diverifikasi
    router.replace(`${basePath}/reports/${id}`);
  }, [basePath, id, router]);

  return (
    <div className="max-w-md mx-auto p-12 text-center space-y-4">
      <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
      <p className="text-sm font-medium text-slate-700">
        Mengalihkan ke halaman detail laporan...
      </p>
      <Link
        href={`${basePath}/reports/${id}`}
        className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:underline"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Buka Rincian Laporan</span>
      </Link>
    </div>
  );
}

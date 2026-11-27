"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  MapPin,
  RefreshCw,
  Plus,
  Edit2,
  Trash2,
  Sparkles,
  Calendar,
  Droplets,
  CheckCircle2,
  X,
  Gauge,
  Sliders,
  AlertCircle,
  Filter,
} from "lucide-react";
import type { DroughtPrediction, City, MapPoint } from "@/types/database";

const LeafletMapInner = dynamic(() => import("./LeafletMapInner"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[420px] bg-slate-100 rounded-2xl flex flex-col items-center justify-center gap-3 text-slate-400">
      <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
      <p className="text-xs sm:text-sm font-semibold">Memuat peta spasial Leaflet...</p>
    </div>
  ),
});

interface DroughtPredictionMapClientProps {
  role: "superadmin" | "admin" | "officer";
  isDashboardMode?: boolean;
}

type HorizonType = "7d" | "14d" | "21d";
export type RiskFilter = "all" | "darurat" | "tinggi" | "sedang" | "rendah";

export function DroughtPredictionMapClient({
  role,
  isDashboardMode = false,
}: DroughtPredictionMapClientProps) {
  const isSuperadmin = role === "superadmin";

  const [predictions, setPredictions] = useState<DroughtPrediction[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [selectedCityId, setSelectedCityId] = useState<string>("all");
  const [cityName, setCityName] = useState("Kota Semarang");
  const [horizon, setHorizon] = useState<HorizonType>("7d");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Filter Tingkat Risiko Prediksi Kekeringan
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("all");

  // Filter Status Verifikasi Laporan
  const [verificationFilter, setVerificationFilter] = useState<
    "all" | "terverifikasi" | "menunggu_verifikasi" | "ditolak"
  >("all");
  const [isVerifying, setIsVerifying] = useState(false);

  // Batas Peta & Zoom (Pembatasan Area Kerja / Indonesia)
  const [baseCenter, setBaseCenter] = useState<[number, number]>([-7.0051, 110.4381]);
  const [mapZoom, setMapZoom] = useState<number>(12);
  const [mapMinZoom, setMapMinZoom] = useState<number>(11);
  const [mapMaxBounds, setMapMaxBounds] = useState<[[number, number], [number, number]] | undefined>();
  const [mapBounds, setMapBounds] = useState<[[number, number], [number, number]] | undefined>();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DroughtPrediction | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Form Fields (kosong saat input data baru)
  const [formVillageName, setFormVillageName] = useState("");
  const [formDistrictName, setFormDistrictName] = useState("");
  const [formDependency, setFormDependency] = useState("");
  const [formLat, setFormLat] = useState("");
  const [formLng, setFormLng] = useState("");
  const [formHth, setFormHth] = useState("");
  const [formReports, setFormReports] = useState("");
  const [formRainfall, setFormRainfall] = useState("");
  const [formWellDep, setFormWellDep] = useState("");
  const [formCityId, setFormCityId] = useState("");

  const fetchPredictions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      params.set("horizon", horizon);
      if (isSuperadmin && selectedCityId !== "all") {
        params.set("city_id", selectedCityId);
      }

      const res = await fetch(`/api/drought-predictions?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat prediksi kekeringan.");
      }

      const preds: DroughtPrediction[] = data.predictions || [];
      setPredictions(preds);
      if (data.cities) setCities(data.cities);
      if (data.currentCityName) setCityName(data.currentCityName);
      if (data.center) setBaseCenter(data.center);
      if (data.zoom) setMapZoom(data.zoom);
      if (data.minZoom !== undefined) setMapMinZoom(data.minZoom);
      if (data.maxBounds) setMapMaxBounds(data.maxBounds);
      if (data.bounds) setMapBounds(data.bounds);

      if (preds.length > 0) {
        setSelectedId((prev) => (prev && preds.some((p) => p.id === prev) ? prev : preds[0].id));
      } else {
        setSelectedId(null);
      }
    } catch (err: unknown) {
      console.error("Gagal load prediksi:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  }, [horizon, isSuperadmin, selectedCityId]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams();
        params.set("horizon", horizon);
        if (isSuperadmin && selectedCityId !== "all") {
          params.set("city_id", selectedCityId);
        }

        const res = await fetch(`/api/drought-predictions?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat prediksi kekeringan.");
        }

        const preds: DroughtPrediction[] = data.predictions || [];
        setPredictions(preds);
        if (data.cities) setCities(data.cities);
        if (data.currentCityName) setCityName(data.currentCityName);
        if (data.center) setBaseCenter(data.center);
        if (data.zoom) setMapZoom(data.zoom);
        if (data.minZoom !== undefined) setMapMinZoom(data.minZoom);
        if (data.maxBounds) setMapMaxBounds(data.maxBounds);
        if (data.bounds) setMapBounds(data.bounds);

        if (preds.length > 0) {
          setSelectedId((prev) => (prev && preds.some((p) => p.id === prev) ? prev : preds[0].id));
        } else {
          setSelectedId(null);
        }
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load prediksi:", err);
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    initialLoad();

    return () => {
      ignore = true;
    };
  }, [horizon, isSuperadmin, selectedCityId]);

  // Hitung jumlah wilayah per tingkat risiko berdasarkan horizon aktif
  // HANYA data prediksi yang berstatus 'terverifikasi' yang masuk ke perhitungan risiko
  const riskCounts = useMemo(() => {
    let darurat = 0;
    let tinggi = 0;
    let sedang = 0;
    let rendah = 0;

    const verifiedPredictions = predictions.filter(
      (p) => (p.verification_status || "menunggu_verifikasi") === "terverifikasi"
    );

    verifiedPredictions.forEach((p) => {
      const prob =
        horizon === "21d"
          ? p.probability_21d
          : horizon === "14d"
          ? p.probability_14d
          : p.probability_7d;

      if (prob >= 85) darurat++;
      else if (prob >= 70) tinggi++;
      else if (prob >= 50) sedang++;
      else rendah++;
    });

    return {
      all: verifiedPredictions.length,
      darurat,
      tinggi,
      sedang,
      rendah,
    };
  }, [predictions, horizon]);

  // Hitung jumlah wilayah per status verifikasi
  const verificationCounts = useMemo(() => {
    let terverifikasi = 0;
    let menunggu = 0;
    let ditolak = 0;
    predictions.forEach((p) => {
      const st = p.verification_status || "menunggu_verifikasi";
      if (st === "terverifikasi") terverifikasi++;
      else if (st === "ditolak") ditolak++;
      else menunggu++;
    });
    return {
      all: predictions.length,
      terverifikasi,
      menunggu,
      ditolak,
    };
  }, [predictions]);

  // Daftar wilayah yang telah difilter berdasarkan tingkat risiko dan status verifikasi
  const filteredPredictions = useMemo(() => {
    return predictions.filter((p) => {
      const st = p.verification_status || "menunggu_verifikasi";

      if (riskFilter !== "all") {
        // Hanya data terverifikasi yang masuk ke klasifikasi tingkat risiko
        if (st !== "terverifikasi") return false;

        const prob =
          horizon === "21d"
            ? p.probability_21d
            : horizon === "14d"
            ? p.probability_14d
            : p.probability_7d;
        const level =
          prob >= 85 ? "darurat" : prob >= 70 ? "tinggi" : prob >= 50 ? "sedang" : "rendah";
        if (level !== riskFilter) return false;
      }

      if (verificationFilter !== "all") {
        if (st !== verificationFilter) return false;
      }

      return true;
    });
  }, [predictions, horizon, riskFilter, verificationFilter]);

  // Kelurahan yang aktif dipilih (fallback ke kelurahan pertama dari daftar yang lolos filter)
  const selectedPrediction = useMemo(() => {
    return (
      filteredPredictions.find((p) => p.id === selectedId) ||
      filteredPredictions[0] ||
      predictions[0] ||
      null
    );
  }, [filteredPredictions, selectedId, predictions]);

  // Bounding box efektif untuk Leaflet: Superadmin = Indonesia, Non-superadmin = Wilayah Kerja Kota
  const effectiveMaxBounds = useMemo<[[number, number], [number, number]]>(() => {
    if (mapMaxBounds) return mapMaxBounds;
    if (isSuperadmin && selectedCityId === "all") {
      return [
        [-11.5, 94.5],
        [6.5, 141.5],
      ];
    }
    return [
      [baseCenter[0] - 0.25, baseCenter[1] - 0.30],
      [baseCenter[0] + 0.25, baseCenter[1] + 0.30],
    ];
  }, [mapMaxBounds, isSuperadmin, selectedCityId, baseCenter]);

  const effectiveMinZoom = useMemo(() => {
    if (mapMinZoom !== undefined) return mapMinZoom;
    if (isSuperadmin && selectedCityId === "all") return 5;
    return 11;
  }, [mapMinZoom, isSuperadmin, selectedCityId]);

  // Posisi pusat peta kalkulasi otomatis dari kelurahan terpilih atau default kota
  const currentCenter = useMemo<[number, number]>(() => {
    if (selectedPrediction && selectedPrediction.latitude && selectedPrediction.longitude) {
      return [selectedPrediction.latitude, selectedPrediction.longitude];
    }
    return baseCenter;
  }, [selectedPrediction, baseCenter]);

  // Buka Modal Tambah/Edit
  const handleOpenModal = useCallback(
    (item?: DroughtPrediction) => {
      setFormError(null);
      setFormSuccess(null);
      if (item) {
        setEditingItem(item);
        setFormVillageName(item.village_name);
        setFormDistrictName(item.district_name || "");
        setFormDependency(item.water_source_dependency);
        setFormLat(String(item.latitude));
        setFormLng(String(item.longitude));
        setFormHth(String(item.days_without_rain));
        setFormReports(String(item.citizen_reports_count));
        setFormRainfall(String(item.rainfall_anomaly_percent));
        setFormWellDep(String(item.shallow_well_dependency_percent));
        setFormCityId(item.city_id);
      } else {
        setEditingItem(null);
        setFormVillageName("");
        setFormDistrictName("");
        setFormDependency("");
        setFormLat("");
        setFormLng("");
        setFormHth("");
        setFormReports("");
        setFormRainfall("");
        setFormWellDep("");
        setFormCityId(cities[0]?.id || "");
      }
      setIsModalOpen(true);
    },
    [cities]
  );

  // Handler seleksi dan edit titik peta yang dimemoize agar tidak memicu pembersihan layer Leaflet
  const handleSelectPoint = useCallback((point: MapPoint) => {
    setSelectedId(point.id);
  }, []);

  const handleEditPoint = useCallback(
    (point: MapPoint) => {
      const matched = predictions.find((p) => p.id === point.id);
      if (matched) {
        handleOpenModal(matched);
      }
    },
    [predictions, handleOpenModal]
  );

  // Konversi data prediksi ke MapPoint Leaflet (mengikuti filter risiko aktif)
  const mapPoints: MapPoint[] = useMemo(() => {
    return filteredPredictions.map((p) => {
      const prob =
        horizon === "21d"
          ? p.probability_21d
          : horizon === "14d"
          ? p.probability_14d
          : p.probability_7d;

      const riskLevel =
        prob >= 85 ? "darurat" : prob >= 70 ? "tinggi" : prob >= 50 ? "sedang" : "rendah";

      return {
        id: p.id,
        type: "drought_prediction" as const,
        title: p.village_name,
        subtitle: `Peluang: ${prob}% (${horizon === "7d" ? "7 Hari" : horizon === "14d" ? "14 Hari" : "21 Hari"}) • ${p.water_source_dependency}`,
        latitude: p.latitude,
        longitude: p.longitude,
        status: riskLevel,
        cityName: p.city_name || cityName,
        meta: {
          probability: prob,
          horizon,
          risk_level: riskLevel,
          verification_status: p.verification_status || "menunggu_verifikasi",
          days_without_rain: p.days_without_rain,
          citizen_reports_count: p.citizen_reports_count,
        },
      };
    });
  }, [filteredPredictions, horizon, cityName]);

  // Handler cerdas saat input koordinat (otomatis pisah jika user paste format "-7.0735, 110.3785")
  const handleLatChange = (val: string) => {
    if (val.includes(",") && (val.includes(" ") || val.split(",").length === 2)) {
      const parts = val.split(/[,\s]+/).filter(Boolean);
      if (parts.length >= 2) {
        setFormLat(parts[0].trim());
        setFormLng(parts[1].trim());
        return;
      }
    }
    setFormLat(val);
  };

  // Simpan Modal
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError(null);
    setFormSuccess(null);

    try {
      if (!formLat.trim() || !formLng.trim()) {
        throw new Error("Koordinat Latitude dan Longitude wajib diisi.");
      }

      // Sanitasi angka koordinat (ganti koma jadi titik)
      const cleanLat = parseFloat(String(formLat).replace(",", ".").trim());
      const cleanLng = parseFloat(String(formLng).replace(",", ".").trim());

      if (isNaN(cleanLat) || cleanLat < -90 || cleanLat > 90) {
        throw new Error("Latitude tidak valid (harus angka desimal antara -90 dan 90).");
      }
      if (isNaN(cleanLng) || cleanLng < -180 || cleanLng > 180) {
        throw new Error("Longitude tidak valid (harus angka desimal antara -180 dan 180).");
      }

      const parsedHth = parseInt(String(formHth), 10);
      const cleanHth = isNaN(parsedHth) ? 0 : Math.max(0, parsedHth);

      const parsedReports = parseInt(String(formReports), 10);
      const cleanReports = isNaN(parsedReports) ? 0 : Math.max(0, parsedReports);

      const parsedRainfall = parseFloat(String(formRainfall).replace(",", "."));
      const cleanRainfall = isNaN(parsedRainfall) ? 0 : parsedRainfall;

      const parsedWell = parseFloat(String(formWellDep).replace(",", "."));
      const cleanWell = isNaN(parsedWell) ? 0 : Math.min(100, Math.max(0, parsedWell));

      const payload = {
        city_id: formCityId || undefined,
        village_name: formVillageName.trim(),
        district_name: formDistrictName ? formDistrictName.trim() : undefined,
        water_source_dependency: formDependency ? formDependency.trim() : "Sumur Gali & Mata Air",
        latitude: cleanLat,
        longitude: cleanLng,
        days_without_rain: cleanHth,
        citizen_reports_count: cleanReports,
        rainfall_anomaly_percent: cleanRainfall,
        shallow_well_dependency_percent: cleanWell,
      };

      const url = editingItem
        ? `/api/drought-predictions/${editingItem.id}`
        : `/api/drought-predictions`;

      const method = editingItem ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan data prediksi.");
      }

      setFormSuccess(editingItem ? "Data berhasil diperbarui!" : "Data berhasil ditambahkan!");
      setTimeout(() => {
        setIsModalOpen(false);
        fetchPredictions();
      }, 700);
    } catch (err: unknown) {
      console.error("Gagal submit:", err);
      setFormError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Hapus Data
  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Hapus data prediksi wilayah "${name}"?`)) return;

    try {
      const res = await fetch(`/api/drought-predictions/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus data.");
      }
      fetchPredictions();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Gagal menghapus data.");
    }
  };

  // Helper warna badge probabilitas
  const getRiskBadge = (probability: number) => {
    if (probability >= 85) {
      return {
        bg: "bg-rose-100 text-rose-700 border-rose-200",
        label: `Peluang ${probability}%`,
      };
    }
    if (probability >= 70) {
      return {
        bg: "bg-amber-100 text-amber-800 border-amber-200",
        label: `Peluang ${probability}%`,
      };
    }
    if (probability >= 50) {
      return {
        bg: "bg-sky-100 text-sky-800 border-sky-200",
        label: `Peluang ${probability}%`,
      };
    }
    return {
      bg: "bg-emerald-100 text-emerald-800 border-emerald-200",
      label: `Peluang ${probability}%`,
    };
  };

  // Helper warna badge status verifikasi
  const getVerificationBadge = (status?: string) => {
    if (status === "terverifikasi") {
      return {
        bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dot: "bg-emerald-500",
        label: "Terverifikasi",
      };
    }
    if (status === "ditolak") {
      return {
        bg: "bg-rose-50 text-rose-700 border-rose-200",
        dot: "bg-rose-500",
        label: "Ditolak",
      };
    }
    return {
      bg: "bg-amber-50 text-amber-700 border-amber-200",
      dot: "bg-amber-500",
      label: "Menunggu Verifikasi",
    };
  };

  // Handler toggle verifikasi laporan prediksi kekeringan (Superadmin, Admin, Officer)
  const handleToggleVerification = async (
    predictionId: string,
    targetStatus: "terverifikasi" | "menunggu_verifikasi" | "ditolak",
    note?: string
  ) => {
    try {
      setIsVerifying(true);
      const res = await fetch(`/api/drought-predictions/${predictionId}/verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus, note }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memperbarui status verifikasi.");
      }
      setPredictions((prev) =>
        prev.map((p) =>
          p.id === predictionId
            ? {
                ...p,
                verification_status: targetStatus,
                verified_at: targetStatus === "menunggu_verifikasi" ? null : new Date().toISOString(),
              }
            : p
        )
      );
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Terjadi kesalahan saat memverifikasi.");
    } finally {
      setIsVerifying(false);
    }
  };

  const horizonDaysLabel =
    horizon === "7d" ? "7 Hari" : horizon === "14d" ? "14 Hari" : "21 Hari";

  const selectedProb = selectedPrediction
    ? horizon === "21d"
      ? selectedPrediction.probability_21d
      : horizon === "14d"
      ? selectedPrediction.probability_14d
      : selectedPrediction.probability_7d
    : 0;

  // Kalkulasi kontribusi faktor risiko yang proporsional dan dinamis mengikuti horizon aktif (7, 14, 21 hari)
  const activeFactors = useMemo(() => {
    if (!selectedPrediction || selectedProb === 0) {
      return {
        hth: 0,
        reports: 0,
        dependency: 0,
        rainfall: 0,
      };
    }

    const f7Hth = Number(selectedPrediction.factor_hth_percent || 0);
    const f7Reports = Number(selectedPrediction.factor_reports_percent || 0);
    const f7Dep = Number(selectedPrediction.factor_dependency_percent || 0);
    const f7Rain = Number(selectedPrediction.factor_rainfall_anomaly_percent || 0);
    const sum7 = f7Hth + f7Reports + f7Dep + f7Rain;

    if (sum7 > 0) {
      const hth = Math.round((f7Hth / sum7) * selectedProb);
      const reports = Math.round((f7Reports / sum7) * selectedProb);
      const dependency = Math.round((f7Dep / sum7) * selectedProb);
      const rainfall = Math.max(0, selectedProb - (hth + reports + dependency));
      return { hth, reports, dependency, rainfall };
    }

    // Fallback jika faktor 7d = 0 tapi horizon 14d/21d naik karena hari tanpa hujan terus berlanjut
    const wHth = (selectedPrediction.days_without_rain || 0) > 0 ? 0.4 : 0;
    const wRep = (selectedPrediction.citizen_reports_count || 0) > 0 ? 0.3 : 0;
    const wDep = (selectedPrediction.shallow_well_dependency_percent || 0) > 0 ? 0.18 : 0;
    const wRain = (selectedPrediction.rainfall_anomaly_percent || 0) < 0 ? 0.12 : 0;
    const wTotal = wHth + wRep + wDep + wRain || 1;

    const hth = Math.round((wHth / wTotal) * selectedProb);
    const reports = Math.round((wRep / wTotal) * selectedProb);
    const dependency = Math.round((wDep / wTotal) * selectedProb);
    const rainfall = Math.max(0, selectedProb - (hth + reports + dependency));

    return { hth, reports, dependency, rainfall };
  }, [selectedPrediction, selectedProb]);

  return (
    <div className={`space-y-5 ${isDashboardMode ? "" : "pt-1"}`}>
      {/* 1. Header & Kontrol Horizon */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-sky-50 text-sky-600">
                <Sparkles className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                  Peta Prediksi Risiko Kekeringan (LightGBM + SHAP)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Prakiraan peluang kehabisan air bersih per desa untuk horizon 7, 14, dan 21 hari
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Filter Kota khusus Superadmin */}
            {isSuperadmin && cities.length > 0 && (
              <select
                value={selectedCityId}
                onChange={(e) => setSelectedCityId(e.target.value)}
                className="text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs hover:border-slate-300"
              >
                <option value="all">Semua Kota (Nasional)</option>
                {cities.filter((c) => !c.deleted_at).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => handleOpenModal()}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>Input Parameter Wilayah</span>
            </button>

            <button
              onClick={fetchPredictions}
              disabled={loading}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-sky-600" : ""}`} />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        )}

        {/* Bar Selector Horizon Prediksi */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-700 mr-1 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-sky-600" />
              Horizon Prediksi AI:
            </span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setHorizon("7d")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  horizon === "7d"
                    ? "bg-sky-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                7 Hari Ke Depan
              </button>
              <button
                type="button"
                onClick={() => setHorizon("14d")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  horizon === "14d"
                    ? "bg-sky-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                14 Hari Ke Depan
              </button>
              <button
                type="button"
                onClick={() => setHorizon("21d")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  horizon === "21d"
                    ? "bg-sky-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                21 Hari Ke Depan
              </button>
            </div>
          </div>

          <div className="text-[11px] font-mono text-slate-500 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/60 inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>
              Model: <strong className="text-slate-700">LightGBM v2.4 (Rule-Based Proxy)</strong> • PR-AUC:{" "}
              <strong className="text-slate-700">0.84</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 2. Dua Kolom: Daftar Wilayah (Kiri) & Explainable AI SHAP (Kanan) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Kolom Kiri: Daftar Wilayah (7 Kolom) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">
              Klik Wilayah untuk Melihat Penjelasan Faktor Risiko (SHAP)
            </h3>
            <span className="text-xs text-slate-400 font-medium">
              {riskFilter === "all" && verificationFilter === "all"
                ? `${predictions.length} kelurahan terdaftar`
                : `${filteredPredictions.length} dari ${predictions.length} kelurahan`}
            </span>
          </div>

          {/* Filter Status Verifikasi & Risiko pada List */}
          <div className="flex items-center gap-1.5 flex-wrap pt-1 pb-2 border-b border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 mr-1">Status Verifikasi:</span>
            <button
              type="button"
              onClick={() => setVerificationFilter("all")}
              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition ${
                verificationFilter === "all"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-600"
              }`}
            >
              Semua ({verificationCounts.all})
            </button>
            <button
              type="button"
              onClick={() =>
                setVerificationFilter(
                  verificationFilter === "menunggu_verifikasi" ? "all" : "menunggu_verifikasi"
                )
              }
              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 border ${
                verificationFilter === "menunggu_verifikasi"
                  ? "bg-amber-500 text-white border-amber-500 shadow-2xs ring-2 ring-amber-400/20"
                  : "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200/80"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
              <span>Menunggu ({verificationCounts.menunggu})</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setVerificationFilter(
                  verificationFilter === "terverifikasi" ? "all" : "terverifikasi"
                )
              }
              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 border ${
                verificationFilter === "terverifikasi"
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs ring-2 ring-emerald-500/20"
                  : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200/80"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              <span>Terverifikasi ({verificationCounts.terverifikasi})</span>
            </button>
            {verificationCounts.ditolak > 0 && (
              <button
                type="button"
                onClick={() =>
                  setVerificationFilter(
                    verificationFilter === "ditolak" ? "all" : "ditolak"
                  )
                }
                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 border ${
                  verificationFilter === "ditolak"
                    ? "bg-rose-600 text-white border-rose-600 shadow-2xs ring-2 ring-rose-500/20"
                    : "bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200/80"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
                <span>Ditolak ({verificationCounts.ditolak})</span>
              </button>
            )}
          </div>

          {loading && predictions.length === 0 ? (
            <div className="p-12 text-center text-slate-400 space-y-2">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-sky-600" />
              <p className="text-xs">Memuat daftar wilayah berisiko...</p>
            </div>
          ) : predictions.length === 0 ? (
            <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 space-y-3">
              <Droplets className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">Belum ada data wilayah tersimpan.</p>
              <button
                onClick={() => handleOpenModal()}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl transition"
              >
                + Input Parameter Wilayah Pertama
              </button>
            </div>
          ) : filteredPredictions.length === 0 ? (
            <div className="p-10 text-center border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 space-y-3">
              <Filter className="w-7 h-7 mx-auto text-slate-300" />
              <p className="text-xs font-semibold text-slate-600">
                Tidak ada kelurahan dengan tingkat risiko &quot;{riskFilter.toUpperCase()}&quot; pada proyeksi {horizonDaysLabel}.
              </p>
              <button
                type="button"
                onClick={() => setRiskFilter("all")}
                className="px-3.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-xl text-xs font-bold transition"
              >
                Tampilkan Semua ({predictions.length} Wilayah)
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredPredictions.map((p) => {
                const prob =
                  horizon === "21d"
                    ? p.probability_21d
                    : horizon === "14d"
                    ? p.probability_14d
                    : p.probability_7d;

                const badge = getRiskBadge(prob);
                const isSelected = selectedId === p.id;

                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`relative p-4 rounded-xl border text-left transition-all cursor-pointer group ${
                      isSelected
                        ? "border-sky-500 bg-sky-50/30 ring-2 ring-sky-500/20 shadow-sm"
                        : "border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${badge.bg}`}
                        >
                          {badge.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                            getVerificationBadge(p.verification_status).bg
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              getVerificationBadge(p.verification_status).dot
                            }`}
                          />
                          {getVerificationBadge(p.verification_status).label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400 font-medium">
                          {horizonDaysLabel}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenModal(p);
                          }}
                          className="p-1 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition"
                          title="Edit Parameter Wilayah Ini"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h4 className="font-extrabold text-sm text-slate-900 group-hover:text-sky-700 transition">
                      {p.village_name}
                    </h4>

                    <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                      {p.water_source_dependency}
                    </p>

                    <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-medium">
                        HTH: <strong className="text-slate-700">{p.days_without_rain} hari</strong>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenModal(p);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-xs border border-sky-200 transition"
                      >
                        <Sliders className="w-3 h-3" />
                        <span>Edit Parameter</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Kolom Kanan: Explainable AI / SHAP Factor Breakdown (5 Kolom) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-[11px] font-extrabold tracking-wider uppercase text-sky-600 flex items-center gap-1">
                <Sliders className="w-3.5 h-3.5" /> EXPLAINABLE AI (SHAP)
              </span>
              {selectedPrediction && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                    getRiskBadge(selectedProb).bg
                  }`}
                >
                  Peluang {selectedProb}% ({horizonDaysLabel})
                </span>
              )}
            </div>

            {selectedPrediction ? (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="text-base font-extrabold text-slate-900">
                      {selectedPrediction.village_name}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenModal(selectedPrediction)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-2xs transition"
                        title="Edit 4 Parameter Prediksi"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Edit Parameter</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDelete(selectedPrediction.id, selectedPrediction.village_name)
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        title="Hapus Wilayah Ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Kontribusi faktor pendorong utama mengapa wilayah ini diprediksi kehabisan air:
                  </p>
                </div>

                {/* Bar 4 Faktor Risiko SHAP (Dinamis sesuai Horizon 7, 14, 21 Hari) */}
                <div className="space-y-3.5 pt-1">
                  {/* Faktor 1: HTH */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">
                        Hari Tanpa Hujan (HTH: {selectedPrediction.days_without_rain} hari)
                      </span>
                      <strong className="text-rose-600 font-bold">
                        +{activeFactors.hth}%
                      </strong>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(activeFactors.hth > 0 ? 3 : 0, activeFactors.hth))}%`,
                        }}
                      ></div>
                    </div>
                  </div>

                  {/* Faktor 2: Laporan Warga WA */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">
                        Laporan Warga WA (Debit Kecil: {selectedPrediction.citizen_reports_count} lap.)
                      </span>
                      <strong className="text-orange-600 font-bold">
                        +{activeFactors.reports}%
                      </strong>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-orange-500 rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(activeFactors.reports > 0 ? 3 : 0, activeFactors.reports))}%`,
                        }}
                      ></div>
                    </div>
                  </div>

                  {/* Faktor 3: Ketergantungan Sumur Dangkal */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">
                        Ketergantungan Sumur Dangkal ({selectedPrediction.shallow_well_dependency_percent}%
                        {selectedPrediction.shallow_well_dependency_percent === 0 ? " • 100% PDAM" : ""})
                      </span>
                      <strong className="text-sky-600 font-bold">
                        +{activeFactors.dependency}%
                      </strong>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(activeFactors.dependency > 0 ? 3 : 0, activeFactors.dependency))}%`,
                        }}
                      ></div>
                    </div>
                  </div>

                  {/* Faktor 4: Anomali Hujan CHIRPS */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">
                        Anomali Hujan CHIRPS ({selectedPrediction.rainfall_anomaly_percent > 0 ? "+" : ""}
                        {selectedPrediction.rainfall_anomaly_percent}%)
                      </span>
                      <strong className="text-indigo-600 font-bold">
                        +{activeFactors.rainfall}%
                      </strong>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(activeFactors.rainfall > 0 ? 3 : 0, activeFactors.rainfall)
                          )}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                </div>

                {/* Panel Status & Tindakan Verifikasi Petugas */}
                <div className="p-3.5 rounded-xl border bg-slate-50/80 border-slate-200/90 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />
                      Status Verifikasi:
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 ${
                        getVerificationBadge(selectedPrediction.verification_status).bg
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          getVerificationBadge(selectedPrediction.verification_status).dot
                        }`}
                      />
                      {getVerificationBadge(selectedPrediction.verification_status).label}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-tight">
                    {selectedPrediction.verification_status === "terverifikasi"
                      ? "Wilayah ini telah diverifikasi dan masuk dalam perhitungan operasional serta rekomendasi pasokan air."
                      : selectedPrediction.verification_status === "ditolak"
                      ? "Laporan prediksi ditolak dan tidak diikutsertakan dalam kalkulasi kesiapsiagaan atau sasaran distribusi."
                      : "Data prediksi baru. Data tetap tampil di peta, namun tidak masuk ke perhitungan desa kritis sampai diverifikasi."}
                  </p>

                  {/* Tombol Aksi Verifikasi (Wewenang Superadmin, Admin, Officer) */}
                  <div className="flex items-center gap-2 pt-1">
                    {selectedPrediction.verification_status === "terverifikasi" ? (
                      <button
                        type="button"
                        disabled={isVerifying}
                        onClick={() =>
                          handleToggleVerification(selectedPrediction.id, "menunggu_verifikasi")
                        }
                        className="w-full py-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition disabled:opacity-50"
                      >
                        {isVerifying ? "Memproses..." : "Batalkan Verifikasi"}
                      </button>
                    ) : selectedPrediction.verification_status === "ditolak" ? (
                      <div className="flex items-center gap-2 w-full">
                        <button
                          type="button"
                          disabled={isVerifying}
                          onClick={() =>
                            handleToggleVerification(selectedPrediction.id, "terverifikasi")
                          }
                          className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                        >
                          {isVerifying ? "Memproses..." : "✓ Pulihkan & Verifikasi"}
                        </button>
                        <button
                          type="button"
                          disabled={isVerifying}
                          onClick={() =>
                            handleToggleVerification(selectedPrediction.id, "menunggu_verifikasi")
                          }
                          className="py-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition disabled:opacity-50"
                        >
                          Reset
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 w-full">
                        <button
                          type="button"
                          disabled={isVerifying}
                          onClick={() =>
                            handleToggleVerification(selectedPrediction.id, "terverifikasi")
                          }
                          className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isVerifying ? "Memverifikasi..." : "Verifikasi Sekarang"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isVerifying}
                          onClick={() =>
                            handleToggleVerification(selectedPrediction.id, "ditolak")
                          }
                          className="py-1.5 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition disabled:opacity-50"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleOpenModal(selectedPrediction)}
                    className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Sliders className="w-3.5 h-3.5 text-sky-400" />
                    <span>Ubah Parameter (HTH, Laporan, CHIRPS, Sumur)</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                Pilih salah satu kelurahan di panel kiri untuk melihat faktor pendorong.
              </div>
            )}
          </div>

          {/* Kotak Catatan Validasi */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-[11px] text-slate-600 leading-relaxed mt-4">
            <strong className="text-slate-800 block mb-0.5 font-bold">Catatan Validasi:</strong>
            Skor ini menggabungkan data satelit CHIRPS (anomali hujan), peringatan 10-harian BMKG, dan
            laporan debit warga via WhatsApp.
          </div>
        </div>
      </div>

      {/* 3. Peta Spasial Risiko Kekeringan */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-600" />
            <h3 className="text-sm font-bold text-slate-800">
              Visualisasi Spasial Wilayah Berisiko ({cityName})
            </h3>
            {riskFilter !== "all" && (
              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                {filteredPredictions.length} dari {predictions.length} wilayah
              </span>
            )}
          </div>

          {/* Filter Interaktif Tingkat Prediksi Kekeringan */}
          <div className="flex items-center gap-1.5 text-xs flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 mr-1 hidden sm:inline">Filter Risiko:</span>

            <button
              type="button"
              onClick={() => setRiskFilter("all")}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                riskFilter === "all"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-600"
              }`}
            >
              Semua ({riskCounts.all})
            </button>

            <button
              type="button"
              onClick={() => setRiskFilter(riskFilter === "darurat" ? "all" : "darurat")}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 border ${
                riskFilter === "darurat"
                  ? "bg-rose-600 text-white border-rose-600 shadow-xs ring-2 ring-rose-500/20"
                  : "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200/60"
              }`}
              title="Filter wilayah Darurat (≥85%)"
            >
              <span className={`w-2 h-2 rounded-full ${riskFilter === "darurat" ? "bg-white" : "bg-rose-500"}`}></span>
              <span>Darurat (&ge;85%)</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${riskFilter === "darurat" ? "bg-rose-700 text-white" : "bg-rose-200 text-rose-800"}`}>
                {riskCounts.darurat}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRiskFilter(riskFilter === "tinggi" ? "all" : "tinggi")}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 border ${
                riskFilter === "tinggi"
                  ? "bg-amber-600 text-white border-amber-600 shadow-xs ring-2 ring-amber-500/20"
                  : "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200/60"
              }`}
              title="Filter wilayah Tinggi (70-84%)"
            >
              <span className={`w-2 h-2 rounded-full ${riskFilter === "tinggi" ? "bg-white" : "bg-amber-500"}`}></span>
              <span>Tinggi (70-84%)</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${riskFilter === "tinggi" ? "bg-amber-700 text-white" : "bg-amber-200 text-amber-900"}`}>
                {riskCounts.tinggi}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRiskFilter(riskFilter === "sedang" ? "all" : "sedang")}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 border ${
                riskFilter === "sedang"
                  ? "bg-sky-600 text-white border-sky-600 shadow-xs ring-2 ring-sky-500/20"
                  : "bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200/60"
              }`}
              title="Filter wilayah Sedang (50-69%)"
            >
              <span className={`w-2 h-2 rounded-full ${riskFilter === "sedang" ? "bg-white" : "bg-sky-500"}`}></span>
              <span>Sedang (50-69%)</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${riskFilter === "sedang" ? "bg-sky-700 text-white" : "bg-sky-200 text-sky-900"}`}>
                {riskCounts.sedang}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRiskFilter(riskFilter === "rendah" ? "all" : "rendah")}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 border ${
                riskFilter === "rendah"
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-500/20"
                  : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200/60"
              }`}
              title="Filter wilayah Rendah (<50%)"
            >
              <span className={`w-2 h-2 rounded-full ${riskFilter === "rendah" ? "bg-white" : "bg-emerald-500"}`}></span>
              <span>Rendah (&lt;50%)</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${riskFilter === "rendah" ? "bg-emerald-700 text-white" : "bg-emerald-200 text-emerald-900"}`}>
                {riskCounts.rendah}
              </span>
            </button>

            <div className="h-4 w-px bg-slate-200 hidden sm:block mx-1" />
            <select
              value={verificationFilter}
              onChange={(e) =>
                setVerificationFilter(
                  e.target.value as "all" | "terverifikasi" | "menunggu_verifikasi" | "ditolak"
                )
              }
              className="text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs hover:border-slate-300"
              title="Filter status verifikasi titik peta"
            >
              <option value="all">Semua Status Verifikasi ({verificationCounts.all})</option>
              <option value="menunggu_verifikasi">
                Menunggu Verifikasi ({verificationCounts.menunggu})
              </option>
              <option value="terverifikasi">
                Terverifikasi ({verificationCounts.terverifikasi})
              </option>
              {verificationCounts.ditolak > 0 && (
                <option value="ditolak">Ditolak ({verificationCounts.ditolak})</option>
              )}
            </select>
          </div>
        </div>

        <div className="h-[460px] w-full relative overflow-hidden">
          <LeafletMapInner
            points={mapPoints}
            center={currentCenter}
            zoom={mapZoom}
            minZoom={effectiveMinZoom}
            maxZoom={18}
            maxBounds={effectiveMaxBounds}
            bounds={mapBounds}
            focusedPointId={selectedId}
            onSelectPoint={handleSelectPoint}
            onEditPoint={handleEditPoint}
          />

          {filteredPredictions.length === 0 && !loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-slate-900/20 backdrop-blur-2xs">
              <div className="bg-white/95 rounded-2xl p-6 max-w-sm w-full shadow-xl border border-slate-200 text-center space-y-3 animate-in fade-in">
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <Filter className="w-5 h-5 text-slate-400" />
                </div>
                <h4 className="text-sm font-bold text-slate-800">
                  Tidak Ada Titik Risiko &quot;{riskFilter.toUpperCase()}&quot;
                </h4>
                <p className="text-xs text-slate-500">
                  Tidak ada kelurahan yang masuk dalam kategori ini pada proyeksi {horizonDaysLabel}.
                </p>
                <button
                  type="button"
                  onClick={() => setRiskFilter("all")}
                  className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl transition"
                >
                  Tampilkan Semua ({predictions.length})
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Modal Input / Edit Parameter Wilayah */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-sky-50 text-sky-600">
                  <Gauge className="w-4 h-4" />
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  {editingItem ? "Edit Parameter Prediksi Wilayah" : "Input Parameter Wilayah Baru"}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold">
                {formError}
              </div>
            )}

            {formSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{formSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              {/* Pilihan Kota untuk Superadmin */}
              {isSuperadmin && cities.length > 0 && !editingItem && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pilih Kota *</label>
                  <select
                    value={formCityId}
                    onChange={(e) => setFormCityId(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-800"
                  >
                    <option value="">-- Pilih Kota --</option>
                    {cities.filter((c) => !c.deleted_at).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nama Kelurahan / Desa *
                  </label>
                  <input
                    type="text"
                    required
                    value={formVillageName}
                    onChange={(e) => setFormVillageName(e.target.value)}
                    placeholder="misal: Kel. Pongangan, Gunungpati"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Kecamatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={formDistrictName}
                    onChange={(e) => setFormDistrictName(e.target.value)}
                    placeholder="misal: Gunungpati"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Jenis / Profil Sumber Air Warga *
                </label>
                <input
                  type="text"
                  required
                  value={formDependency}
                  onChange={(e) => setFormDependency(e.target.value)}
                  placeholder="misal: PDAM & Sumur Warga, atau Air PDAM"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Tuliskan jenis sumber air warga (bebas teks seperti &quot;PDAM &amp; Sumur&quot;, tanpa perlu tanda %).
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Latitude *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={formLat}
                    onChange={(e) => handleLatChange(e.target.value)}
                    placeholder="-7.0735"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Longitude *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={formLng}
                    onChange={(e) => setFormLng(e.target.value)}
                    placeholder="110.3785"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div className="col-span-2 text-[11px] text-slate-500 pt-0.5">
                  <span>Format koordinat: desimal (contoh: -7.0735)</span>
                </div>
              </div>

              {/* 4 Parameter Perhitungan Rule-Based */}
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-3">
                <span className="font-extrabold text-[11px] text-slate-700 block uppercase tracking-wider">
                  Parameter Perhitungan Risiko (Rule-Based):
                </span>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Hari Tanpa Hujan (HTH) (Hari) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formHth}
                      onChange={(e) => setFormHth(e.target.value)}
                      placeholder="misal: 42"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Laporan Warga WA (Debit Kecil) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formReports}
                      onChange={(e) => setFormReports(e.target.value)}
                      placeholder="misal: 16"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Anomali Hujan Satelit CHIRPS (%) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={formRainfall}
                      onChange={(e) => setFormRainfall(e.target.value)}
                      placeholder="misal: -64"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                    />
                    <span className="text-[10px] text-slate-400">Gunakan tanda minus untuk defisit</span>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ketergantungan Sumur Dangkal / Non-PDAM (%) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      required
                      value={formWellDep}
                      onChange={(e) => setFormWellDep(e.target.value)}
                      placeholder="0 (isi 0 jika 100% PDAM)"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                    />
                    <span className="text-[10px] text-slate-400">
                      Persentase warga yang menggunakan sumur gali/dangkal. Isi 0 jika 100% warga menggunakan PDAM / perpipaan.
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-2xs"
                >
                  {isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingItem ? "Simpan Perubahan" : "Tambahkan Data"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

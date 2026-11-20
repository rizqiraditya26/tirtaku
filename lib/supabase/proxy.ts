import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          if (headers) {
            Object.entries(headers).forEach(([key, value]) =>
              supabaseResponse.headers.set(key, value)
            );
          }
        },
      },
    }
  );

  // Jangan jalankan kode apa pun antara createServerClient dan supabase.auth.getClaims().
  // Memanggil getClaims() akan memvalidasi token dan memperbarui sesi (refresh token)
  // jika telah kedaluwarsa sesuai rekomendasi Supabase SSR.
  await supabase.auth.getClaims();

  // PENTING: Objek supabaseResponse harus dikembalikan apa adanya agar cookie tersimpan.
  return supabaseResponse;
}

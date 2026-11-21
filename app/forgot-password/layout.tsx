import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lupa Password — TIRTAKu",
  description: "Kirim tautan reset password ke email Anda.",
};

export default function ForgotPasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

import type { Metadata } from "next";
import { RegisterForm } from "@/features/auth/register-form";

export const metadata: Metadata = {
  title: "Register",
  description: "Request access to Genzura. A superadmin reviews every registration.",
};

export default function RegisterPage() {
  return <RegisterForm />;
}

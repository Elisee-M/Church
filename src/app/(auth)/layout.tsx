import Image from "next/image";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-2">
      <aside className="hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div>
          <p className="font-display text-2xl font-semibold tracking-[-0.03em]">Genzura</p>
          <p className="mt-3 max-w-sm text-sm leading-6 text-primary-foreground/80">
            Church property and rental management for organizations that need one clear record of
            buildings, people and money.
          </p>
        </div>

        <div className="max-w-md">
          <p className="font-display text-[36px] font-semibold leading-[1.15] tracking-[-0.03em]">
            Every building, tenant and rent payment in one place.
          </p>
          <p className="mt-6 text-sm leading-6 text-primary-foreground/80">
            Built for EAR Shyira diocese and every organization that manages property with
            Genzura.
          </p>
        </div>
      </aside>

      <main className="relative flex min-h-dvh items-center justify-center px-4 py-10 sm:px-6">
        <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
          <LanguageSwitcher compact />
          <ThemeToggle />
        </div>
        <div className="absolute left-4 top-5 flex items-center gap-2 lg:hidden">
          <Image
            src="/assets/genzura-logo.png"
            alt="Genzura"
            width={1536}
            height={1024}
            priority
            className="h-10 w-auto object-contain"
          />
        </div>
        <div className="w-full max-w-[420px] pt-14 lg:pt-0">{children}</div>
      </main>
    </div>
  );
}

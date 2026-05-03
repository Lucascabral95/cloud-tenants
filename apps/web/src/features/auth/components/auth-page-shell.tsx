import type { ReactNode } from "react";
import { AuthFooterLinks } from "./auth-footer-links";
import { AuthLogo } from "./auth-logo";

type AuthPageShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export function AuthPageShell({ title, subtitle, children }: AuthPageShellProps) {
  return (
    <main className="flex min-h-screen flex-col bg-[#fbfbfa] text-[#111111]">
      <section className="flex flex-1 items-start justify-center px-5 pb-10 pt-16 sm:items-center sm:pt-10">
        <div className="w-full max-w-[380px]">
          <AuthLogo />
          <div className="mt-7 text-center">
            <h1 className="text-balance text-[26px] font-semibold leading-[1.12] tracking-normal text-[#111111]">
              {title}
            </h1>
            {subtitle ? <p className="mx-auto mt-2 max-w-[330px] text-sm leading-5 text-[#9b9a97]">{subtitle}</p> : null}
          </div>
          <div className="mt-8">{children}</div>
        </div>
      </section>
      <AuthFooterLinks />
    </main>
  );
}

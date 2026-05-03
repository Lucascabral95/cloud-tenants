"use client";

import { passwordRequirements } from "../schemas/auth.schemas";

type PasswordRequirementsProps = {
  value: string;
};

export function PasswordRequirements({ value }: PasswordRequirementsProps) {
  return (
    <div className="mt-2 grid gap-1.5 rounded-md bg-[#f7f7f5] px-3 py-2">
      {passwordRequirements.map((requirement) => {
        const isMet = requirement.test(value);

        return (
          <div
            className={isMet ? "flex items-center gap-2 text-xs text-[#237a57]" : "flex items-center gap-2 text-xs text-[#787774]"}
            key={requirement.id}
          >
            <span
              aria-hidden="true"
              className={
                isMet
                  ? "flex h-4 w-4 items-center justify-center rounded-full bg-[#237a57] text-[10px] font-semibold text-white"
                  : "h-4 w-4 rounded-full border border-[#d6d4d0] bg-white"
              }
            >
              {isMet ? "OK" : null}
            </span>
            <span>{requirement.label}</span>
          </div>
        );
      })}
    </div>
  );
}

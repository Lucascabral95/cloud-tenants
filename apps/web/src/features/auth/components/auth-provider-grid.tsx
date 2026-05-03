import { AuthProviderButton } from "./auth-provider-button";

export function AuthProviderGrid() {
  return (
    <div className="grid grid-cols-6 gap-2">
      <AuthProviderButton className="col-span-2" icon={<span className="text-[#4285f4]">G</span>} label="Google" />
      <AuthProviderButton className="col-span-2" icon={<span className="text-[#111111]">A</span>} label="Apple" />
      <AuthProviderButton className="col-span-2" icon={<span className="text-[#f25022]">M</span>} label="Microsoft" />
      <AuthProviderButton className="col-span-2 col-start-2" icon={<span>#</span>} label="Passkey" />
      <AuthProviderButton className="col-span-2" icon={<span>S</span>} label="SSO" />
    </div>
  );
}

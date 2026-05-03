import Link from "next/link";

type AuthRouteLinkProps = {
  label: string;
  action: string;
  href: string;
};

export function AuthRouteLink({ label, action, href }: AuthRouteLinkProps) {
  return (
    <p className="mt-6 text-center text-sm text-[#787774]">
      {label}{" "}
      <Link className="font-medium text-[#37352f] underline underline-offset-2 hover:text-[#111111]" href={href}>
        {action}
      </Link>
    </p>
  );
}

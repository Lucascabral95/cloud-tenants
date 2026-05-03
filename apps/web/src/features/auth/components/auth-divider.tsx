type AuthDividerProps = {
  label?: string;
};

export function AuthDivider({ label = "o continua con" }: AuthDividerProps) {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-[#9b9a97]">
      <div className="h-px flex-1 bg-[#e6e4df]" />
      <span>{label}</span>
      <div className="h-px flex-1 bg-[#e6e4df]" />
    </div>
  );
}

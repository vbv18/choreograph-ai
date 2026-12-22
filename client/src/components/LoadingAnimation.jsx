import Logo from "./Logo.jsx";

export default function LoadingAnimation() {
  return (
    <div
      role="status"
      className="flex items-center gap-2.5 text-sm text-ink-muted"
    >
      <Logo size={24} isDancing />
      Thinking
    </div>
  );
}

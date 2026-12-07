import type { ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "default" | "ghost";
  block?: boolean;
}

export function Button({ variant = "default", block, className = "", type = "button", ...rest }: Props) {
  const cls = ["wf-btn", variant === "primary" && "wf-btn-primary", variant === "ghost" && "wf-btn-ghost", block && "wf-btn-block", className].filter(Boolean).join(" ");
  return <button type={type} className={cls} {...rest} />;
}

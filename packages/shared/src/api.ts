import { z } from "zod";

export const RegisterSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200),
  displayName: z.string().trim().min(2).max(32),
});
export const LoginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });
export const ResetRequestSchema = z.object({ email: z.string().trim().toLowerCase().email() });
export const ResetConfirmSchema = z.object({ token: z.string().min(10), password: z.string().min(8).max(200) });

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  role: "admin" | "user";
}

export interface AuthResponse {
  token: string;
  user: UserDto;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

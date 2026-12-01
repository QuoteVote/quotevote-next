"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation } from "@apollo/client/react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { AccessField } from "@/components/Access/AccessField";
import { UPDATE_USER } from "@/graphql/mutations";
import { env } from "@/config/env";
import { setRefreshToken, setToken } from "@/lib/auth";
import type { LoginApiResponse } from "@/lib/auth/restLogin";
import { replaceGqlError } from "@/lib/utils/replaceGqlError";
import type { ChangePasswordDialogProps } from "@/types/settings";
import type { UpdateUserResponse } from "@/types/test";

/** Same rule as the password reset page and the backend (#748). */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
const PASSWORD_PATTERN = /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/;
const PASSWORD_HINT = `At least ${PASSWORD_MIN_LENGTH} characters, with upper and lower case and a number`;

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
      .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`)
      .regex(PASSWORD_PATTERN, "Use upper and lower case letters and a number"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

const EMPTY: ChangePasswordValues = { currentPassword: "", password: "", confirmPassword: "" };

/**
 * Signs in again with the new password. A new password ends every sign-in made
 * before it (#748), this one included, so this keeps the member signed in here.
 * Resolves to false when it couldn't, and the member signs in again when asked.
 */
async function renewSignIn(username: string, password: string): Promise<boolean> {
  try {
    // The current password check only exists on the 2.0 backend, so this goes to its
    // sign-in route directly rather than trying the legacy one first.
    const response = await fetch(`${env.serverUrl.replace(/\/$/, "")}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) return false;
    const data = (await response.json()) as LoginApiResponse;
    if (!data.accessToken) return false;
    setToken(data.accessToken);
    if (data.refreshToken) setRefreshToken(data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

/**
 * Change Password, under Account in Settings. It has its own form, so changing
 * the password never saves the email or theme, and vice versa. The current
 * password is required, and the new one ends sign-ins on other devices (#748).
 */
export default function ChangePasswordDialog({ userId, username }: ChangePasswordDialogProps) {
  const [open, setOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [updateUser, { loading }] = useMutation<UpdateUserResponse>(UPDATE_USER);
  const [renewing, setRenewing] = useState(false);
  const busy = loading || renewing;

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY,
  });

  const handleOpenChange = (next: boolean) => {
    if (busy) return;
    setOpen(next);
    if (!next) {
      form.reset(EMPTY);
      setShowPassword(false);
    }
  };

  const onSubmit = async (values: ChangePasswordValues) => {
    try {
      await updateUser({
        variables: {
          user: { _id: userId, password: values.password, currentPassword: values.currentPassword },
        },
      });
    } catch (err) {
      const message = replaceGqlError(
        err instanceof Error ? err.message : "Couldn't change your password"
      );
      const field = /current password/i.test(message) ? "currentPassword" : "password";
      form.setError(field, { message }, { shouldFocus: true });
      return;
    }

    setRenewing(true);
    const stillSignedIn = await renewSignIn(username, values.password);
    setRenewing(false);
    toast.success(
      stillSignedIn
        ? "Password changed. Other devices are signed out."
        : "Password changed. Sign in again with your new password when asked."
    );
    form.reset(EMPTY);
    setShowPassword(false);
    setOpen(false);
  };

  // The dialog renders in a portal, but React still bubbles its submit to the
  // Settings form around the trigger, so stop it here.
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.stopPropagation();
    void form.handleSubmit(onSubmit)(event);
  };

  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button type="button" className="qv-auth-btn" data-testid="change-password-button" disabled={!userId}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="8" cy="15" r="4" />
            <path d="m10.8 12.2 9.2-9.2M17 6l3 3M15 8l2 2" />
          </svg>
          Change password
        </button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        data-testid="change-password-dialog"
        className="qv-auth qv-inv-popover gap-4 p-6 font-redesign sm:max-w-[380px]"
      >
        <DialogHeader className="text-left">
          <DialogTitle className="qv-auth-display text-[22px]! tracking-[-0.02em]!">Change password</DialogTitle>
          <DialogDescription className="sr-only">
            Choose a new password for signing in to Quote.Vote.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <AccessField
            id="current-password"
            type="password"
            label="Current password"
            autoComplete="current-password"
            revealed={showPassword}
            error={errors.currentPassword?.message}
            {...form.register("currentPassword")}
          />
          <AccessField
            id="new-password"
            type="password"
            label="New password"
            autoComplete="new-password"
            revealable
            revealed={showPassword}
            onRevealChange={setShowPassword}
            hint={errors.password ? undefined : PASSWORD_HINT}
            error={errors.password?.message}
            {...form.register("password")}
          />
          <AccessField
            id="confirm-new-password"
            type="password"
            label="Confirm new password"
            autoComplete="new-password"
            revealed={showPassword}
            error={errors.confirmPassword?.message}
            {...form.register("confirmPassword")}
          />
          <div className="flex justify-end gap-2.5">
            <button type="button" className="qv-auth-btn" onClick={() => handleOpenChange(false)} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="qv-auth-btn qv-auth-btn-primary" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Change password
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

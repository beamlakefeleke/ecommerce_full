"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2Icon, ShieldCheckIcon } from "lucide-react";

import { authApi } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { HOME_PATH } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage
} from "@/components/ui/form";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  otp: z.string().optional()
});

type FormValues = z.infer<typeof schema>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [needsOtp, setNeedsOtp] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", otp: "" }
  });

  const submitting = form.formState.isSubmitting;

  async function onSubmit(values: FormValues) {
    try {
      await authApi.login({
        email: values.email,
        password: values.password,
        otp: values.otp || undefined
      });
      const next = searchParams.get("next");
      router.replace(next && next.startsWith("/dashboard") ? next : HOME_PATH);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.code === "2fa") {
        setNeedsOtp(true);
        form.setError("otp", { message: "Enter the 6-digit code from your authenticator" });
        return;
      }
      toast.error(err instanceof ApiError ? err.message : "Login failed. Please try again.");
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="you@addismart.com"
                  disabled={needsOtp || submitting}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  disabled={needsOtp || submitting}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {needsOtp && (
          <FormField
            control={form.control}
            name="otp"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="flex items-center gap-2">
                  <ShieldCheckIcon className="size-4" /> Two-factor code
                </FormLabel>
                <FormControl>
                  <Input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="123456"
                    maxLength={6}
                    autoFocus
                    disabled={submitting}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting && <Loader2Icon className="size-4 animate-spin" />}
          {needsOtp ? "Verify & sign in" : "Sign in"}
        </Button>
      </form>
    </Form>
  );
}

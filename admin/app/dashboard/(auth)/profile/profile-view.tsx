"use client";

import { useState } from "react";
import { Loader2Icon, ShieldCheckIcon, ShieldOffIcon } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useSession } from "@/providers/session-provider";
import {
  useChangePassword,
  useDisable2fa,
  useEnable2fa,
  useSetup2fa
} from "@/hooks/queries/use-settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { generateAvatarFallback } from "@/lib/utils";

export function ProfileView() {
  const { user } = useSession();

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Profile" description="Your account and security settings" />

      {/* Identity card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="bg-primary text-primary-foreground flex size-14 shrink-0 items-center justify-center rounded-full text-lg font-semibold">
              {generateAvatarFallback(user.fullName)}
            </div>
            <div>
              <p className="font-semibold">{user.fullName}</p>
              <p className="text-muted-foreground text-sm">{user.email}</p>
              <div className="mt-1 flex items-center gap-2">
                <Badge variant="secondary">{user.role?.name ?? (user.isSuperAdmin ? "Super Admin" : "Staff")}</Badge>
                {user.isSuperAdmin && <Badge>Super Admin</Badge>}
              </div>
            </div>
          </div>
          <Separator />
          <div className="text-sm">
            <p className="text-muted-foreground">Permissions</p>
            <p className="mt-1">
              {user.permissions.includes("*")
                ? "Full access (wildcard)"
                : `${user.permissions.length} permission(s): ${user.permissions.slice(0, 5).join(", ")}${user.permissions.length > 5 ? "…" : ""}`}
            </p>
          </div>
        </CardContent>
      </Card>

      <ChangePasswordCard />
      <TwoFactorCard twoFactorEnabled={user.twoFactorEnabled} email={user.email} />
    </div>
  );
}

function ChangePasswordCard() {
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirm, setConfirm] = useState("");

  const valid = current && newPw.length >= 8 && newPw === confirm;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Change password</CardTitle>
        <CardDescription>Changing your password logs you out of all sessions.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Current password</Label>
          <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </div>
        <div className="space-y-2">
          <Label>New password (min 8 chars)</Label>
          <Input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" />
        </div>
        <div className="space-y-2">
          <Label>Confirm new password</Label>
          <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          {confirm && newPw !== confirm && (
            <p className="text-destructive text-xs">Passwords do not match</p>
          )}
        </div>
        <Button
          disabled={change.isPending || !valid}
          onClick={async () => {
            await change.mutateAsync({ current_password: current, new_password: newPw });
            setCurrent(""); setNewPw(""); setConfirm("");
          }}>
          {change.isPending && <Loader2Icon className="size-4 animate-spin" />} Update password
        </Button>
      </CardContent>
    </Card>
  );
}

function TwoFactorCard({ twoFactorEnabled, email }: { twoFactorEnabled: boolean; email: string }) {
  const setup = useSetup2fa();
  const enable = useEnable2fa();
  const disable = useDisable2fa();

  const [secret, setSecret] = useState<string | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [disablePassword, setDisablePassword] = useState("");

  async function handleSetup() {
    const res = await setup.mutateAsync();
    setSecret(res.secret);
    setUri(res.uri);
    setOtp("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {twoFactorEnabled
            ? <ShieldCheckIcon className="size-5 text-emerald-500" />
            : <ShieldOffIcon className="text-muted-foreground size-5" />}
          Two-factor authentication
        </CardTitle>
        <CardDescription>
          {twoFactorEnabled
            ? "2FA is active. Each login requires a 6-digit code from your authenticator app."
            : "Add an extra layer of security. You will need an authenticator app (Google Authenticator, Authy)."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!twoFactorEnabled ? (
          <>
            {!secret ? (
              <Button variant="outline" disabled={setup.isPending} onClick={handleSetup}>
                {setup.isPending && <Loader2Icon className="size-4 animate-spin" />}
                Set up 2FA
              </Button>
            ) : (
              <div className="space-y-4">
                <div className="rounded-lg bg-muted p-4">
                  <p className="mb-2 text-sm font-medium">Scan this key in your authenticator app:</p>
                  <p className="font-mono text-lg tracking-widest">{secret}</p>
                  <p className="text-muted-foreground mt-1 text-xs break-all">{uri}</p>
                </div>
                <div className="space-y-2">
                  <Label>Enter the 6-digit code to confirm</Label>
                  <div className="flex gap-2">
                    <Input
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="123456"
                      className="max-w-32"
                    />
                    <Button
                      disabled={enable.isPending || otp.length !== 6}
                      onClick={async () => {
                        await enable.mutateAsync(otp);
                        setSecret(null); setUri(null); setOtp("");
                      }}>
                      {enable.isPending && <Loader2Icon className="size-4 animate-spin" />} Activate
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm">
              To disable 2FA, confirm with your account password.
            </p>
            <div className="flex gap-2">
              <Input
                type="password"
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                placeholder="Your password"
                className="max-w-xs"
                autoComplete="current-password"
              />
              <ConfirmDialog
                title="Disable two-factor authentication?"
                description="Your account will be less secure. You can re-enable at any time."
                confirmLabel="Disable 2FA"
                variant="destructive"
                onConfirm={async () => {
                  await disable.mutateAsync(disablePassword);
                  setDisablePassword("");
                }}
                trigger={
                  <Button variant="destructive" disabled={!disablePassword || disable.isPending}>
                    {disable.isPending && <Loader2Icon className="size-4 animate-spin" />} Disable 2FA
                  </Button>
                }
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

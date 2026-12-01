import { Alert, Label, Text, clx } from "@medusajs/ui"
import { Button, Input, Select } from "@/components/controls"
import { useMemo, useState, type FormEvent, type ReactNode } from "react"
import { Link, Navigate } from "react-router"
import { ErrorState, SkeletonBlock } from "@/components/ui"
import { ApiError, useAuthOptions, useMe, useRegister } from "@/lib/api"
import type { AuthOptions, Registration } from "@/lib/types"
import { AuthLayout, SuccessBadge } from "./AuthLayout"

const EMPTY: Registration = { name: "", email: "", password: "", mobile: "", role: "", state: "", district: "", employeeId: "" }

// Client-side checks mirror the API's (the API re-validates everything).
function validate(f: Registration, confirm: string, opts: AuthOptions): Partial<Record<keyof Registration | "confirm", string>> {
  const e: Partial<Record<keyof Registration | "confirm", string>> = {}
  if (!f.name.trim()) e.name = "Enter your full name"
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter a valid email address"
  const digits = f.mobile.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "")
  if (!/^[6-9]\d{9}$/.test(digits)) e.mobile = "Enter a 10-digit Indian mobile number"
  if (!f.role) e.role = "Choose your role"
  if (!f.state) e.state = "Choose your state"
  if (!/^[A-Za-z0-9][A-Za-z0-9/-]{1,29}$/.test(f.employeeId.trim())) e.employeeId = "Enter your employee ID (letters, numbers, / or -)"
  if (f.password.length < opts.passwordMinLength) e.password = `Use at least ${opts.passwordMinLength} characters`
  else if (f.password.length > opts.passwordMaxLength) e.password = `Use at most ${opts.passwordMaxLength} characters`
  if (confirm !== f.password) e.confirm = "Passwords don't match"
  return e
}

export function RegisterPage() {
  const { data: me } = useMe()
  const opts = useAuthOptions()
  const register = useRegister()
  const [form, setForm] = useState<Registration>(EMPTY)
  const [confirm, setConfirm] = useState("")
  const [touched, setTouched] = useState(false)

  const districts = useMemo(() => opts.data?.states.find((s) => s.key === form.state)?.districts ?? [], [opts.data, form.state])
  if (me) return <Navigate to={`/${me.state}`} replace />

  if (register.isSuccess)
    return (
      <AuthLayout title="Request sent">
        <div className="flex flex-col items-start gap-4">
          <SuccessBadge />
          <Text>
            Thanks, <strong>{form.name.trim().split(" ")[0]}</strong>. Your registration for <strong>{form.email.trim()}</strong> has been sent to the State
            Admin for {opts.data?.states.find((s) => s.key === form.state)?.name}.
          </Text>
          <Text className="text-ui-fg-subtle">You'll be able to sign in once it's approved. If the email was already registered, sign in with your existing password.</Text>
          <Button asChild className="mt-2">
            <Link to="/login?registered=1">Go to sign in</Link>
          </Button>
        </div>
      </AuthLayout>
    )

  if (opts.error) return <AuthLayout title="Request an account"><ErrorState error={opts.error} onRetry={() => opts.refetch()} /></AuthLayout>
  if (!opts.data) return <AuthLayout title="Request an account"><SkeletonBlock className="h-[520px]" /></AuthLayout>

  const local = validate(form, confirm, opts.data)
  const server = register.error instanceof ApiError ? register.error.fields ?? {} : {}
  const show_ = (k: keyof Registration | "confirm") => (touched ? local[k] : undefined) ?? (server as Record<string, string>)[k]
  const set = <K extends keyof Registration>(k: K, v: Registration[K]) => {
    setForm((f) => ({ ...f, [k]: v, ...(k === "state" ? { district: "" } : {}) }))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(local).length) {
      document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus()
      return
    }
    register.mutate({ ...form, name: form.name.trim(), email: form.email.trim(), employeeId: form.employeeId.trim() })
  }

  const generalError = register.error && !(register.error instanceof ApiError && register.error.fields)

  return (
    <AuthLayout title="Request an account" sub="A State Admin reviews every request before the account can sign in.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {generalError && (
          <Alert variant={register.error instanceof ApiError && register.error.code === "rate_limited" ? "warning" : "error"}>
            {register.error instanceof ApiError ? register.error.message : "Couldn't reach the server. Try again."}
          </Alert>
        )}

        <Field id="name" label="Full name" error={show_("name")}>
          <Input id="name" autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!show_("name")} maxLength={100} />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="email" label="Official email" error={show_("email")}>
            <Input id="email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!show_("email")} />
          </Field>
          <Field id="mobile" label="Mobile number" error={show_("mobile")}>
            <Input id="mobile" type="tel" autoComplete="tel-national" inputMode="numeric" placeholder="98765 43210" value={form.mobile} onChange={(e) => set("mobile", e.target.value)} aria-invalid={!!show_("mobile")} />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="role" label="Role" error={show_("role")}>
            <Select value={form.role} onValueChange={(v) => set("role", v)}>
              <Select.Trigger id="role" aria-invalid={!!show_("role")}>
                <Select.Value placeholder="Select your role" />
              </Select.Trigger>
              <Select.Content>
                {opts.data.roles.map((r) => (
                  <Select.Item key={r} value={r}>
                    {r}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </Field>
          <Field id="employeeId" label="Employee ID" error={show_("employeeId")}>
            <Input id="employeeId" value={form.employeeId} onChange={(e) => set("employeeId", e.target.value)} aria-invalid={!!show_("employeeId")} maxLength={30} />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="state" label="State" error={show_("state")}>
            <Select value={form.state} onValueChange={(v) => set("state", v)}>
              <Select.Trigger id="state" aria-invalid={!!show_("state")}>
                <Select.Value placeholder="Select state" />
              </Select.Trigger>
              <Select.Content>
                {opts.data.states.map((s) => (
                  <Select.Item key={s.key} value={s.key}>
                    {s.name}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </Field>
          <Field id="district" label="District" hint="optional" error={show_("district")}>
            <Select value={form.district || "__all"} onValueChange={(v) => set("district", v === "__all" ? "" : v)} disabled={!form.state}>
              <Select.Trigger id="district">
                <Select.Value placeholder={form.state ? "All districts" : "Choose a state first"} />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="__all">All districts (state level)</Select.Item>
                {districts.map((d) => (
                  <Select.Item key={d} value={d}>
                    {d}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </Field>
        </div>

        <Field id="password" label="Password" hint={`at least ${opts.data.passwordMinLength} characters`} error={show_("password")}>
          <div className="relative">
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              aria-invalid={!!show_("password")}
            />
          </div>
          <Strength password={form.password} min={opts.data.passwordMinLength} />
        </Field>

        <Field id="confirm" label="Confirm password" error={show_("confirm")}>
          <Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={!!show_("confirm")} />
        </Field>

        <Button type="submit" size="large" className="mt-2 w-full" isLoading={register.isPending}>
          Submit for approval
        </Button>
      </form>

      <div className="border-ui-border-base mt-8 border-t pt-6 text-center">
        <Text size="small" className="text-ui-fg-subtle">
          Already have an account?{" "}
          <Link to="/login" className="text-ui-fg-interactive font-medium hover:underline">
            Sign in
          </Link>
        </Text>
      </div>
    </AuthLayout>
  )
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} size="small" weight="plus">
        {label}
        {hint && <span className="text-ui-fg-muted ml-1 font-normal">({hint})</span>}
      </Label>
      {children}
      {error && (
        <Text size="xsmall" className="text-ui-fg-error" role="alert">
          {error}
        </Text>
      )}
    </div>
  )
}

/** Length-based strength hint (length is what matters most). */
function Strength({ password, min }: { password: string; min: number }) {
  if (!password) return null
  const n = password.length
  const level = n < min ? 0 : n < 14 ? 1 : n < 18 ? 2 : 3
  const labels = ["Too short", "OK", "Good", "Strong"]
  const colors = ["var(--tag-red-icon)", "var(--tag-orange-icon)", "var(--tag-green-icon)", "var(--tag-green-icon)"]
  return (
    <div className="mt-1 flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className={clx("h-1 flex-1 rounded-full")} style={{ background: i < Math.max(1, level) ? colors[level] : "var(--bg-component)" }} />
        ))}
      </div>
      <Text size="xsmall" style={{ color: colors[level] }}>
        {labels[level]}
      </Text>
    </div>
  )
}

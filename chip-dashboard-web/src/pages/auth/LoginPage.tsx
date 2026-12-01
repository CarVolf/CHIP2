import { Alert, Label, Text } from "@medusajs/ui"
import { Button, Input } from "@/components/controls"
import { useState, type FormEvent } from "react"
import { Link, Navigate, useNavigate, useSearchParams } from "react-router"
import { ApiError, useLogin, useMe } from "@/lib/api"
import { AuthLayout } from "./AuthLayout"

/** Only allow redirects back into the app (no open redirects). */
export function safeNext(next: string | null): string | null {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : null
}

export function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { data: me } = useMe()
  const login = useLogin()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [touched, setTouched] = useState(false)

  const next = safeNext(params.get("next"))
  if (me) return <Navigate to={next ?? `/${me.state}`} replace />

  const emailErr = touched && !/^\S+@\S+\.\S+$/.test(email.trim()) ? "Enter your email address" : undefined
  const pwErr = touched && !password ? "Enter your password" : undefined

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!/^\S+@\S+\.\S+$/.test(email.trim()) || !password) return
    login.mutate(
      { email: email.trim(), password },
      { onSuccess: ({ user }) => navigate(next ?? `/${user.state}`, { replace: true }) },
    )
  }

  const err = login.error
  const errCode = err instanceof ApiError ? err.code : null
  const variant = errCode === "pending_approval" ? "info" : errCode === "locked" || errCode === "rate_limited" ? "warning" : "error"

  return (
    <AuthLayout title="Sign in" sub="Use the email and password you registered with.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {params.get("registered") && !err && (
          <Alert variant="success" dismissible>
            Registration received. You can sign in once a State Admin approves it.
          </Alert>
        )}
        {params.get("expired") && !err && <Alert variant="info">Your session has ended. Please sign in again.</Alert>}
        {err && (
          <Alert variant={variant} role="alert">
            {err instanceof ApiError ? err.message : "Couldn't reach the server. Check your connection and try again."}
          </Alert>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email" size="small" weight="plus">
            Email
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoFocus
            placeholder="name@health.gov.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!emailErr}
            aria-describedby={emailErr ? "email-err" : undefined}
          />
          {emailErr && (
            <Text id="email-err" size="xsmall" className="text-ui-fg-error">
              {emailErr}
            </Text>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password" size="small" weight="plus">
            Password
          </Label>
          <div className="relative">
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={!!pwErr}
              aria-describedby={pwErr ? "pw-err" : undefined}
            />
          </div>
          {pwErr && (
            <Text id="pw-err" size="xsmall" className="text-ui-fg-error">
              {pwErr}
            </Text>
          )}
        </div>

        <Button type="submit" size="large" className="mt-2 w-full" isLoading={login.isPending}>
          Sign in
        </Button>
        <Text size="small" className="text-ui-fg-subtle text-center">
          Forgot your password? Contact your State Admin.
        </Text>
      </form>

      <div className="border-ui-border-base mt-8 border-t pt-6 text-center">
        <Text size="small" className="text-ui-fg-subtle">
          New to CHIP 2.0?{" "}
          <Link to="/register" className="text-ui-fg-interactive font-medium hover:underline">
            Request an account
          </Link>
        </Text>
      </div>
    </AuthLayout>
  )
}
